import bpy,numpy as np,json,cv2,gzip,struct
bpy.ops.wm.open_mainfile(filepath='/tmp/baked2.blend'); MX=4.; out=bytearray(); groups=[]; OUT='v2/site/assets/'; import os; os.makedirs(OUT,exist_ok=True)
def den(a):
    m=a[...,3]>0; c=a[...,:3].astype(np.float32); e=np.sqrt(np.clip(c/MX,0,1)); 
    # riduce il rumore senza sfumare gli spigoli di luce, poi riempie i bordi vuoti
    e=cv2.bilateralFilter(e,7,.05,3); w=m.astype(np.float32); f=e*w[...,None]
    for s in (2,6,20): 
        b=cv2.GaussianBlur(f,(0,0),s); k=cv2.GaussianBlur(w,(0,0),s); fill=(w<.5)&(k>1e-3); f[fill]=b[fill]/k[fill][:,None]; w[fill]=1
    return f

L={k:den(np.load(f'/tmp/l2_{k}.npy').astype(np.float32)) for k in('off','int','ext','str')}
cv2.imwrite(OUT+'luce.webp',(L['off'][...,::-1]*255+.5).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,84])
cv2.imwrite(OUT+'luci.webp',(np.dstack([L['str'].max(2),L['ext'].max(2),L['int'].max(2)])*255+.5).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,84])
def attr(o,n,k):
    a=np.zeros(len(o.data.loops)*k,np.float32); 
    if n in o.data.uv_layers: o.data.uv_layers[n].data.foreach_get('uv',a)
    else: o.data.color_attributes[n].data.foreach_get('color',a)
    return a.reshape(-1,k)
def add(b,al=2):
    while len(out)%al: out.append(0)
    o=len(out); out.extend(b); return o
P0=np.array([-10,-1,-27],np.float32); PS=20.
for on in('static','detail','lamp','bulb'):
    o=bpy.data.objects[on]; me=o.data; me.calc_loop_triangles(); co=np.zeros(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); lv=np.zeros(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',lv)
    ls=np.zeros(len(me.polygons),np.int32); me.polygons.foreach_get('loop_start',ls); lt=np.zeros(len(me.polygons),np.int32); me.polygons.foreach_get('loop_total',lt); mi=np.zeros(len(me.polygons),np.int32); me.polygons.foreach_get('material_index',mi); no=np.zeros(len(me.polygons)*3,np.float32); me.polygons.foreach_get('normal',no); no=no.reshape(-1,3)
    ln=np.repeat(no,lt,0); lm=np.repeat(mi,lt)
    tl=np.zeros(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('loops',tl); tl=tl.reshape(-1,3); tm=lm[tl[:,0]]
    p=co[lv]; p=np.stack([p[:,0],p[:,2],-p[:,1]],1); n=np.stack([ln[:,0],ln[:,2],-ln[:,1]],1)
    uv0=attr(o,'UVMap',2); tint=attr(o,'Col',4)[:,:3]
    ex=attr(o,'UVLight',2) if on=='static' else None
    A={}
    if on=='detail': B={k:attr(o,'B_'+k,4)[:,:3] for k in('off','int','ext','str')}; A={'off':B['off'],'art':np.stack([B['int'].max(1),B['ext'].max(1),B['str'].max(1)],1)}
    for m in range(len(me.materials)):
        t=tl[tm==m]
        if not len(t): continue
        u,inv=np.unique(t.ravel(),return_inverse=True); q=np.clip((p[u]-P0)/PS*65535+.5,0,65535).astype(np.uint16)
        g=dict(m=me.materials[m].name.split('.')[0],k=on,nv=len(u),ni=len(inv)); g['pos']=add(q.tobytes())
        c=uv0[u]; c=c-np.floor(c.min(0)); g['uvs']=float(max(1,np.ceil(c.max()))); g['uv']=add(np.clip(c/g['uvs']*65535,0,65535).astype(np.uint16).tobytes())
        g['tint']=add(np.clip(np.sqrt(tint[u]/2)*255+.5,0,255).astype(np.uint8).tobytes())
        if ex is not None: g['uv2']=add((np.clip(ex[u],0,1)*65535).astype(np.uint16).tobytes())
        for k,v in A.items(): g[k.lower()]=add(np.clip(np.sqrt(v[u]/MX)*255+.5,0,255).astype(np.uint8).tobytes())
        g['idx']=add(inv.astype(np.uint32 if len(u)>65535 else np.uint16).tobytes()); g['i32']=len(u)>65535; groups.append(g); print(g['m'],g['nv'],g['ni']//3,g['uvs'])
json.dump(dict(p0=P0.tolist(),ps=PS,groups=groups,**json.load(open('lights.json'))),open(OUT+'scena.json','w'),separators=(',',':'))
open(OUT+'scena.bin','wb').write(bytes(out)); print(len(out))
