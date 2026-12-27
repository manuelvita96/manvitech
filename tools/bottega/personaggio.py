import bpy,glob,os,sys,math
import numpy as np, cv2
from mathutils import Vector,Matrix
from PIL import Image
which,out,size,clips=sys.argv[1],sys.argv[2],int(sys.argv[3]),[c.split(':') for c in sys.argv[4:]]
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; S.render.fps=30
bpy.ops.import_scene.fbx(filepath=f'{which}/{which}.fbx')
arm=bpy.data.objects['Bip01']; me=[o for o in bpy.data.objects if o.type=='MESH'][0]
for o in list(bpy.data.objects):
    if o not in(arm,me): bpy.data.objects.remove(o)
for a in list(bpy.data.actions): bpy.data.actions.remove(a)
arm.name='Rig'; me.name='Body'
bpy.context.view_layer.objects.active=me; md=me.modifiers.new('d','DECIMATE'); md.ratio=.55; me.modifiers.move(len(me.modifiers)-1,0); bpy.ops.object.modifier_apply(modifier='d')
# --- texture
def tex(kind,part):
    f=glob.glob(f'{which}/*_{part}_{kind}.tga'); return Image.open(f[0]) if f else None
def manuel(part,im):
    a=np.asarray(im.convert('RGB').resize((1600,1600),Image.LANCZOS)).astype(np.float32); rng=np.random.default_rng(3)
    Y,X=np.mgrid[0:1600,0:1600]; k=2.0
    if part=='body':
        sat=a.max(2)-a.min(2); lum=a.mean(2); m=((sat<14)&(lum>75)).astype(np.float32); m=cv2.GaussianBlur(m,(0,0),1.2)[...,None]
        base=np.array([54,60,78],np.float32)*np.ones_like(a)
        def band(c,p,o,w): return (((c-o)%p)<w).astype(np.float32)[...,None]
        for c in (X,Y):
            base=base*(1-.35*band(c,56,0,16))
            base=base*(1-.55*band(c,56,30,3))+np.array([176,170,160])*.55*band(c,56,30,3)
            base=base*(1-.3*band(c,56,40,2))+np.array([150,70,70])*.3*band(c,56,40,2)
        cx=np.abs(X-398*k-1*0); red=((cx<30*k)&(Y>335*k)&(Y<565*k)).astype(np.float32); red=cv2.GaussianBlur(red,(0,0),1)[...,None]
        base=base*(1-red)+np.array([176,30,42])*red
        shade=np.clip(lum/228,0,1.1)[...,None]**1.3
        a=a*(1-m)+base*shade*m
    else:
        m=np.zeros((1600,1600),np.float32)
        P=np.array([[238,285],[262,318],[300,338],[338,318],[362,303],[400,300],[438,303],[462,318],[500,338],[538,318],[562,285],[552,340],[520,385],[470,402],[400,410],[330,402],[280,385],[248,340]])*k
        cv2.fillPoly(m,[P.astype(np.int32)],1.); lip=np.zeros_like(m); cv2.ellipse(lip,(int(402*k),int(323*k)),(int(43*k),int(15*k)),0,0,360,1.,-1); m=m*(1-lip)
        m=cv2.GaussianBlur(m,(0,0),13)*(1-cv2.GaussianBlur(lip,(0,0),2.5))
        n=cv2.GaussianBlur(rng.random((1600,1600)).astype(np.float32),(0,0),sigmaX=.9,sigmaY=3); n=(n-n.min())/(n.max()-n.min())
        al=np.clip(m*(.45+1.0*n),0,.88)[...,None]; a=a*(1-al)+np.array([44,30,23],np.float32)*al
    return Image.fromarray(np.clip(a,0,255).astype(np.uint8))
def bimg(im,name,noncolor=False,sz=1024):
    p=f'/tmp/{out}_{name}.png'; im.resize((sz,sz),Image.LANCZOS).save(p); b=bpy.data.images.load(p)
    if noncolor: b.colorspace_settings.name='Non-Color'
    return b
for sl in me.material_slots:
    part=sl.material.name.split('_')[-1].split('.')[0]; m=bpy.data.materials.new(part); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']
    b.inputs['Metallic'].default_value=0; b.inputs['Roughness'].default_value={'body':.82,'head':.6,'opacity':.7}[part]
    c=tex('color',part)
    if out=='manuel' and part!='opacity': c=manuel(part,c)
    t=nt.nodes.new('ShaderNodeTexImage')
    if part=='opacity':
        t.image=bimg(c.convert('RGBA'),part,sz=size//2); nt.links.new(t.outputs['Color'],b.inputs['Base Color']); nt.links.new(t.outputs['Alpha'],b.inputs['Alpha'])
        m.surface_render_method='BLENDED'; me_two=True; m.use_backface_culling=False
    else:
        t.image=bimg(c.convert('RGB'),part,sz=size); nt.links.new(t.outputs['Color'],b.inputs['Base Color'])
        if 0: n=tex('normal',part); tn=nt.nodes.new('ShaderNodeTexImage'); tn.image=bimg(n.convert('RGB'),part+'_n',True,size//2)
        if 0: nm=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs['Color'],nm.inputs['Color']); nt.links.new(nm.outputs['Normal'],b.inputs['Normal'])
        m.use_backface_culling=True
    sl.material=m
print('SLOTS',[s.material.name for s in me.material_slots])
if out=='manuel':
    # occhiali: posizione ricavata dai bulbi oculari
    uv=me.data.uv_layers[0].data; hi=[i for i,s in enumerate(me.material_slots) if s.material.name=='head'][0]; pts={1:[],-1:[]}
    for p in me.data.polygons:
        if p.material_index!=hi: continue
        for li in p.loop_indices:
            u,v=uv[li].uv
            if abs(u%1-.262)<.05 and abs((v%1)-(1-.931))<.05:
                w=me.matrix_world@me.data.vertices[me.data.loops[li].vertex_index].co; pts[1 if w.x>0 else -1].append(w)
    eye={s:Vector((sum(q.x for q in l)/len(l),min(q.y for q in l),sum(q.z for q in l)/len(l))) for s,l in pts.items()}; print('EYES',eye)
    gm=bpy.data.materials.new('glasses'); gm.use_nodes=True; gb=gm.node_tree.nodes['Principled BSDF']; gb.inputs['Base Color'].default_value=(.12,.1,.09,1); gb.inputs['Metallic'].default_value=.8; gb.inputs['Roughness'].default_value=.35
    parts=[]
    def tube(P,cyc):
        cu=bpy.data.curves.new('g','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.0013; cu.bevel_resolution=1; sp=cu.splines.new('POLY'); sp.points.add(len(P)-1)
        for q,pp in zip(P,sp.points): pp.co=(*q,1)
        sp.use_cyclic_u=cyc; o=bpy.data.objects.new('g',cu); S.collection.objects.link(o); parts.append(o)
    yf=min(eye[1].y,eye[-1].y)-.016; z=(eye[1].z+eye[-1].z)/2-.003
    for s in (1,-1):
        P=[]
        for i in range(20):
            t=i/20*2*math.pi; c,sn=math.cos(t),math.sin(t); f=lambda v:math.copysign(abs(v)**.55,v)
            x=eye[s].x+f(c)*.0245; P.append((x,yf+max(0,abs(x)-.03)*.25,z+f(sn)*.0175))
        tube(P,True); tube([(eye[s].x+s*.0245,yf+.006,z+.008),(s*.071,yf+.02,z+.007),(s*.078,yf+.10,z+.004)],False)
    tube([(eye[-1].x+.0245,yf,z+.005),(0,yf-.003,z+.008),(eye[1].x-.0245,yf,z+.005)],False)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); g=bpy.context.object; g.name='Glasses'; g.data.materials.clear(); g.data.materials.append(gm)
    vg=g.vertex_groups.new(name='Bip01 Head'); vg.add(range(len(g.data.vertices)),1,'REPLACE')
    g.parent=arm; g.matrix_parent_inverse=arm.matrix_world.inverted(); g.modifiers.new('a','ARMATURE').object=arm
# --- animazioni
order=[]
def walk(b): order.append(b.name); [walk(c) for c in b.children]
[walk(b) for b in arm.data.bones if not b.parent]
arm.animation_data_create()
base_mw=arm.matrix_world.copy()
for name,f,s0,s1,step in clips:
    s0,s1,step=int(s0),int(s1),int(step); before=set(bpy.data.objects); bacts=set(bpy.data.actions)
    bpy.ops.import_scene.fbx(filepath=f'a/{f}.fbx'); new=[o for o in bpy.data.objects if o not in before]; src=[o for o in new if o.type=='ARMATURE'][0]; h=[o for o in new if o.name.startswith('Motion')]
    S.render.fps=30; frames=list(range(s0,s1+1,step)); 
    if frames[-1]!=s1: frames.append(s1)
    data=[]
    for fr in frames:
        S.frame_set(fr); off=h[0].matrix_world.translation.copy() if h else Vector(); off.z=0
        data.append({b.name:Matrix.Translation(-off)@src.matrix_world@b.matrix for b in src.pose.bones})
    act=bpy.data.actions.new(name); arm.animation_data.action=act
    arm.matrix_world=base_mw
    prev={}
    for k,(fr,d) in enumerate(zip(frames,data)):
        t=(fr-s0)+1; pose={}
        for bn in order:
            pb=arm.pose.bones[bn]; par=pb.parent
            rest=arm.data.bones[bn].matrix_local; pr=par and arm.data.bones[par.name].matrix_local
            basis0=(pose[par.name]@pr.inverted()@rest) if par else rest
            if bn in d:
                q=(base_mw.inverted()@d[bn]).to_quaternion()
                loc=(base_mw.inverted()@d[bn]).translation if bn=='Bip01 Pelvis' else basis0.translation
                M=Matrix.LocRotScale(loc,q,None)
            else: M=basis0
            pose[bn]=M; L=basis0.inverted()@M; pb.rotation_mode='QUATERNION'; q=L.to_quaternion()
            if bn in prev and prev[bn].dot(q)<0: q=-q
            prev[bn]=q; pb.rotation_quaternion=q
            if not any(w in bn for w in ('Finger','Toe','Nub','Eye','Mouth','Lip','Brow','Cheek','Tongue','Jaw','Lid')) or k==0: pb.keyframe_insert('rotation_quaternion',frame=t)
            if bn=='Bip01 Pelvis': pb.location=L.translation; pb.keyframe_insert('location',frame=t)
    tr=arm.animation_data.nla_tracks.new(); tr.name=name; st=tr.strips.new(name,1,act); arm.animation_data.action=None
    for o in new: bpy.data.objects.remove(o)
    for a in set(bpy.data.actions)-bacts-{act}: bpy.data.actions.remove(a)
bpy.ops.object.select_all(action='DESELECT')
for pb in arm.pose.bones: pb.rotation_quaternion=(1,0,0,0); pb.location=(0,0,0)
bpy.ops.export_scene.gltf(filepath=f'out2/{out}.glb',export_format='GLB',export_image_format='WEBP',export_image_quality=78,export_animation_mode='NLA_TRACKS',export_force_sampling=False,export_optimize_animation_size=True,export_yup=True,export_skins=True,export_morph=False)
bpy.ops.wm.save_as_mainfile(filepath=f'/tmp/{out}.blend')
