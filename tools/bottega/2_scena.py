import bpy,math,random,sys
import numpy as np
from mathutils import Vector as V, Matrix
random.seed(11); R=random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
TILE={'paving':2.6,'plaster':3.4,'stone':1.9,'roof':1.5,'wood':1.1,'shutter':1,'trim':1.3,'metal':1,'glass':1,'floor':1.6}
TILE['roof2']=1.5; CAPS=True
M={k:dict(v=[],f=[],uv=[],c=[]) for k in list(TILE)+['roof2','lamp','bulb','leaf']}
def quad(m,p,uv=None,col=(1,1,1)):
    d=M[m]; i=len(d['v']); d['v']+=[tuple(q) for q in p]; d['f'].append(tuple(range(i,i+len(p))))
    if uv is None:
        a,b,c=V(p[0]),V(p[1]),V(p[2]); n=(b-a).cross(c-b); t=TILE.get(m,1); ax=max(range(3),key=lambda k:abs(n[k]))
        uv=[((q[1],q[2]) if ax==0 else (q[0],q[2]) if ax==1 else (q[0],q[1])) for q in p]; uv=[(x/t,y/t) for x,y in uv]
    d['uv']+=uv; d['c']+=[(*col,1)]*len(p)
class Fr:
    def __init__(s,A,B): s.A=V((A[0],A[1],0)); B=V((B[0],B[1],0)); s.L=(B-s.A).length; s.u=(B-s.A)/s.L; s.n=V((s.u.y,-s.u.x,0))
    def __call__(s,a,z,d=0): return s.A+s.u*a+V((0,0,z))+s.n*d
def rect(F,m,s0,s1,z0,z1,d=0,col=(1,1,1),uv=None): quad(m,[F(s0,z0,d),F(s1,z0,d),F(s1,z1,d),F(s0,z1,d)],uv,col)
def box(F,m,s0,s1,z0,z1,d0,d1,col=(1,1,1),uv=None,back=False):
    rect(F,m,s0,s1,z0,z1,d1,col,uv)
    quad(m,[F(s0,z1,d1),F(s1,z1,d1),F(s1,z1,d0),F(s0,z1,d0)],None,col); quad(m,[F(s0,z0,d0),F(s1,z0,d0),F(s1,z0,d1),F(s0,z0,d1)],None,col)
    quad(m,[F(s0,z0,d0),F(s0,z0,d1),F(s0,z1,d1),F(s0,z1,d0)],None,col); quad(m,[F(s1,z0,d1),F(s1,z0,d0),F(s1,z1,d0),F(s1,z1,d1)],None,col)
    if back: quad(m,[F(s1,z0,d0),F(s0,z0,d0),F(s0,z1,d0),F(s1,z1,d0)],None,col)
GREEN=(.10,.19,.13); BROWN=(.28,.15,.08); GREY=(.30,.36,.36)
def plant(c,r,n,cols,h=1.0,wall=None):
    for _ in range(n):
        t=R(0,6.28); q=math.acos(R(-.5,1)); rr=r*R(.55,1)
        p=V((math.cos(t)*math.sin(q)*rr,math.sin(t)*math.sin(q)*rr,math.cos(q)*rr*h))+V(c)
        leaf(p,R(.05,.09),random.choice(cols))
def leaf(p,s,col):
    a=V((R(-1,1),R(-1,1),R(-.4,1))).normalized(); b=a.cross(V((R(-1,1),R(-1,1),R(-1,1)))).normalized(); k=R(.6,1.25); col=tuple(x*k for x in col)
    quad('leaf',[p-a*s,p+b*s*.5,p+a*s,p-b*s*.5],[(0,0)]*4,col)
LEAF=[(.10,.20,.05),(.16,.28,.07),(.07,.15,.05)]; GER=LEAF*2+[(.75,.05,.07),(.8,.16,.25)]
def cyl(m,c,r0,r1,h,n=12,col=(1,1,1)):
    c=V(c); T=[(math.cos(i/n*6.2832),math.sin(i/n*6.2832)) for i in range(n+1)]
    for i in range(n):
        (a,b),(a2,b2)=T[i],T[i+1]; quad(m,[c+V((a*r0,b*r0,0)),c+V((a2*r0,b2*r0,0)),c+V((a2*r1,b2*r1,h)),c+V((a*r1,b*r1,h))],None,col); quad(m,[c+V((0,0,h)),c+V((a*r1,b*r1,h)),c+V((a2*r1,b2*r1,h))],None,col)
TERRA=(1.1,.52,.32)
def pot(x,y,s=1,kind=0):
    cyl('trim',(x,y,0),.17*s,.25*s,.42*s,12,TERRA); cyl('trim',(x,y,.40*s),.28*s,.28*s,.07*s,12,TERRA)
    if kind==1: 
        for k in range(5): plant((x,y,(.75+k*.28)*s),(.3-.05*k)*s,45,LEAF,1)
    else: plant((x,y,.72*s),.38*s,80,GER if kind==0 else LEAF)
LAMPS=[]
def lantern(F,s,z):
    box(F,'metal',s-.02,s+.02,z+.25,z+.29,0,.55); box(F,'metal',s-.03,s+.03,z,z+.5,0,.03); c=F(s,z,.5)
    G=Fr((c.x-.11,c.y-.11),(c.x+.11,c.y-.11))
    box(G,'metal',-.02,.24,z+.19,z+.24,-.24,.02,back=True); box(G,'lamp',.02,.2,z-.12,z+.19,-.2,-.02,back=True); box(G,'metal',.0,.22,z-.15,z-.12,-.22,0,back=True)
    LAMPS.append(c+V((0,0,.0)))
def window(F,o,shut):
    s0,s1,z0,z1=o['r']; w=s1-s0; ar=o.get('arch'); dp=.2
    zt=z1-(w/2 if ar else 0)
    # spallette
    tc=(1,1,1); quad('trim',[F(s0,z0,0),F(s0,z0,-dp),F(s0,zt,-dp),F(s0,zt,0)][::-1]); quad('trim',[F(s1,z0,-dp),F(s1,z0,0),F(s1,zt,0),F(s1,zt,-dp)][::-1]); quad('trim',[F(s0,z0,0),F(s1,z0,0),F(s1,z0,-dp),F(s0,z0,-dp)])
    if ar:
        cx=(s0+s1)/2; r=w/2; P=[(cx-math.cos(i/10*math.pi)*r,zt+math.sin(i/10*math.pi)*r) for i in range(11)]
        for i in range(10):
            (a,b),(a2,b2)=P[i],P[i+1]; corner=(s0,z1) if i<5 else (s1,z1)
            quad(o['wm'],[F(a,b),F(a2,b2),F(*corner)],None,o['wc']); quad('trim',[F(a,b,-dp),F(a2,b2,-dp),F(a2,b2),F(a,b)])
            k=1+.17/r; o1=(cx+(a-cx)*k,zt+(b-zt)*k); o2=(cx+(a2-cx)*k,zt+(b2-zt)*k); g=.985+R(-.07,.07)
            quad('trim',[F(a,b,.04),F(a2,b2,.04),F(*o2,.04),F(*o1,.04)],None,(g,g,g)); quad('trim',[F(*o1,.04),F(*o2,.04),F(*o2),F(*o1)],None)
        quad(o['wm'],[F(s0,z1),F(P[5][0],P[5][1]),F(s1,z1)],None,o['wc']) if False else None
    else: quad('trim',[F(s0,z1,-dp),F(s1,z1,-dp),F(s1,z1,0),F(s0,z1,0)])
    f=.13; box(F,'trim',s0-f,s0,z0,zt,0,.045); box(F,'trim',s1,s1+f,z0,zt,0,.045)
    if not ar: box(F,'trim',s0-f-.04,s1+f+.04,z1,z1+.17,0,.07)
    if o['k']=='door':
        rect(F,'wood',s0,s1,z0,z1,-dp+.01,(o.get('dc') or (1,1,1))); [box(F,'wood',a,b,c,d,-dp+.01,-dp+.05,(.8,.8,.8)) for a,b,c,d in ((s0+.1,(s0+s1)/2-.06,.25,1.0),((s0+s1)/2+.06,s1-.1,.25,1.0),(s0+.1,(s0+s1)/2-.06,1.15,zt-.05),((s0+s1)/2+.06,s1-.1,1.15,zt-.05))]
        box(F,'trim',s0-.15,s1+.15,0,.12,0,.28); return
    if o['k']=='shop': return
    box(F,'trim',s0-.2,s1+.2,z0-.1,z0,0,.13)
    if shut=='closed':
        for a,b in ((s0,(s0+s1)/2),((s0+s1)/2,s1)): box(F,'shutter',a+.01,b-.01,z0+.01,z1-.01,-.08,-.03,o['sc'],[(0,0),(1,0),(1,1.4),(0,1.4)])
        return
    rect(F,'glass',s0,s1,z0,z1,-dp+.01); fc=(1.7,1.55,1.35)
    for a,b,c,d in ((s0,s0+.06,z0,z1),(s1-.06,s1,z0,z1),(s0,s1,z0,z0+.06),(s0,s1,z1-.06,z1),((s0+s1)/2-.035,(s0+s1)/2+.035,z0,z1),(s0,s1,z0+(z1-z0)*.62,z0+(z1-z0)*.62+.035)): box(F,'trim',a,b,c,d,-dp+.01,-dp+.05,fc)
    hw=w/2; q=[(0,0),(1,0),(1,1.4),(0,1.4)]
    a1,a2=R(.02,.10),R(.02,.35)
    for side,an in ((-1,a1),(1,a2)):
        hs=s0 if side<0 else s1; P0=F(hs,0,.05); dr=F.u*side*math.cos(an)+F.n*math.sin(an); P1=P0+dr*hw
        G=Fr(P1,P0) if side<0 else Fr(P0,P1); box(G,'shutter',0,hw,z0+.01,z1-.01,0,.045,o['sc'],q,back=True)
    if o.get('fl'):
        box(F,'trim',s0+.05,s1-.05,z0,z0+.17,.0,.2,TERRA)
        for k in range(5): plant(F(s0+.12+k*(w-.24)/4,z0+.26,.12),.17,24,GER)
def facade(A,B,h,wm='plaster',col=(1,1,1),ops=(),sc=GREEN,plinth=True,shut=None,cornice=True):
    F=Fr(A,B); xs={0,F.L}; zs={0,h}
    for o in ops: xs|={o['r'][0],o['r'][1]}; zs|={o['r'][2],o['r'][3]}; o.update(wm=wm,wc=col); o.setdefault('sc',sc)
    xs=sorted(xs); zs=sorted(zs)
    for i in range(len(xs)-1):
        for j in range(len(zs)-1):
            cx,cz=(xs[i]+xs[i+1])/2,(zs[j]+zs[j+1])/2
            if any(o['r'][0]<cx<o['r'][1] and o['r'][2]<cz<o['r'][3] for o in ops): continue
            rect(F,wm,xs[i],xs[i+1],zs[j],zs[j+1],0,col)
    for o in ops: window(F,o,o.get('sh') or random.choice(['open','open','closed']))
    if plinth:
        cuts=sorted([(o['r'][0]-.14,o['r'][1]+.14) for o in ops if o['r'][2]<.5]); a=0
        for c0,c1 in cuts+[(F.L,F.L)]:
            if c0-a>.05: box(F,'stone',a,c0,0,.75+.0,0,.05); 
            a=max(a,c1)
    if cornice: box(F,'trim',0,F.L,h-.16,h,0,.12,(1.05,1,.93))
    return F
def W(s,z,w=.95,h=1.5,**k): return dict(k='win',r=(s-w/2,s+w/2,z,z+h),**k)
def D(s,w=1.25,h=2.7,arch=True,**k): return dict(k='door',r=(s-w/2,s+w/2,0,h),arch=arch,**k)
def roof(x0,y0,x1,y1,h,wm='plaster',col=(1,1,1),sl=.33,ov=.55):
    lx=(x1-x0)>=(y1-y0); X0,Y0,X1,Y1=x0-ov,y0-ov,x1+ov,y1+ov
    P=lambda a,b,z:(a,b,z) if lx else (b,a,z)
    a0,a1,b0,b1=(X0,X1,Y0,Y1) if lx else (Y0,Y1,X0,X1); mid=(b0+b1)/2; hw=(b1-b0)/2; ze=h-.02; zr=ze+hw*sl; t=TILE['roof']; SL=math.hypot(hw,hw*sl)
    def Q(m,p,uv=None,c=(1,1,1)):
        if not lx: p=p[::-1]; uv=uv and uv[::-1]
        quad(m,p,uv,c)
    Q('roof',[P(a0,b0,ze),P(a1,b0,ze),P(a1,mid,zr),P(a0,mid,zr)],[(a0/t,SL/t),(a1/t,SL/t),(a1/t,0),(a0/t,0)]); Q('roof',[P(a1,b1,ze),P(a0,b1,ze),P(a0,mid,zr),P(a1,mid,zr)],[(a1/t,SL/t),(a0/t,SL/t),(a0/t,0),(a1/t,0)])
    Q('wood',[P(a1,b0,ze-.05),P(a0,b0,ze-.05),P(a0,mid,zr-.05),P(a1,mid,zr-.05)]); Q('wood',[P(a0,b1,ze-.05),P(a1,b1,ze-.05),P(a1,mid,zr-.05),P(a0,mid,zr-.05)])
    n=int((a1-a0)/.6)
    for i in range(n+1):      # travetti e bocche dei coppi: danno il profilo mosso alla gronda
        a=a0+.05+i*(a1-a0-.1)/n
        for b,s in ((b0,1),(b1,-1)):
            G=Fr(P(a-.04,b,0),P(a+.04,b,0)) if lx else Fr(P(a+.04,b,0),P(a-.04,b,0)); sg=1 if (s>0) else -1
            box(G,'wood',0,.08,ze-.17,ze-.05,*( (-.6,-.04) if s>0 else (.04,.6) ),back=True)
    m=int((a1-a0)/.19) if CAPS else 0
    for i in range(m):
        a=a0+(i+.5)*(a1-a0)/m
        for b,s in ((b0,1),(b1,-1)):
            k=3; pts=[(math.cos(j/k*math.pi)*.08,math.sin(j/k*math.pi)*.075) for j in range(k+1)]; g=R(.7,1.15)
            for j in range(k):
                (c,d),(c2,d2)=pts[j],pts[j+1]; e=.35
                Q('roof2',[P(a+c,b-.03*s,ze+d),P(a+c,b+e*s,ze+d+e*sl),P(a+c2,b+e*s,ze+d2+e*sl),P(a+c2,b-.03*s,ze+d2)][::1 if s>0 else -1],[(.03+c,.3),(.03+c,.1),(.03+c2,.1),(.03+c2,.3)],(g,g,g))
    for a,s in ((x0 if lx else y0,-1),(x1 if lx else y1,1)):   # timpani
        c0,c1=(y0,y1) if lx else (x0,x1); p=[P(a,c0,h-.2),P(a,c1,h-.2),P(a,mid,h+((c1-c0)/2)*sl)]
        if s<0: p=p[::-1]
        if not lx: p=p[::-1]
        quad(wm,p,None,col)
    Q('trim',[P(a0,mid-.12,zr-.02),P(a1,mid-.12,zr-.02),P(a1,mid,zr+.09),P(a0,mid,zr+.09)],None,TERRA); Q('trim',[P(a1,mid+.12,zr-.02),P(a0,mid+.12,zr-.02),P(a0,mid,zr+.09),P(a1,mid,zr+.09)],None,TERRA)
OCRA=(.86,.60,.32); CREMA=(.90,.78,.58); ROSA=(.82,.50,.37); BIANCO=(.92,.86,.75); SENAPE=(.80,.55,.25); ST=(1,1,1)
def fl2(L,n,z,**k): return [W(L*(i+.5)/n,z,**k) for i in range(n)]

facade((-9,13),(-9,22),8.6,'plaster',ROSA,[W(3,1.1,sh='open'),D(6.4)]+fl2(9,2,4.3),GREEN)
facade((9,22),(9,13),8.6,'plaster',OCRA,[D(2.4),W(6,1.1,sh='open')]+fl2(9,2,4.3),GREY)
F=facade((-9,22),(-4,22),9,'plaster',SENAPE,[D(1.4),W(3.6,1.1,fl=1,sh='open')]+fl2(5,2,4.3,sh='open'),GREEN); lantern(F,4.6,3.2)
F=facade((4,22),(9,22),8.7,'plaster',BIANCO,[W(1.4,1.1,fl=1,sh='open'),D(3.6)]+fl2(5,2,4.3,sh='open'),BROWN); lantern(F,.4,3.2)
SF=facade((-4,22),(4,22),8.4,'stone',ST,[dict(k='shop',r=(.55,3.15,.55,2.85)),dict(k='shop',r=(3.4,4.6,0,2.85)),dict(k='shop',r=(4.85,7.45,.55,2.85))]+[W(1.6,4.7,fl=1,sh='open'),W(4,4.7,fl=1,sh='open'),W(6.4,4.7,fl=1,sh='open')],GREEN,plinth=False)
# interno
I=lambda a,z,d:SF(a,z,-d); d0,d1=.2,3.6
rect(Fr(SF(.3,0,-d1),SF(7.7,0,-d1)),'plaster',0,7.4,0,2.95,0,BIANCO)
quad('plaster',[I(.3,0,d0),I(.3,0,d1),I(.3,2.95,d1),I(.3,2.95,d0)],None,BIANCO); quad('plaster',[I(7.7,0,d1),I(7.7,0,d0),I(7.7,2.95,d0),I(7.7,2.95,d1)],None,BIANCO)
quad('floor',[I(.3,.02,d0),I(7.7,.02,d0),I(7.7,.02,d1),I(.3,.02,d1)],None,(1,1,1)); quad('plaster',[I(.3,2.95,d1),I(7.7,2.95,d1),I(7.7,2.95,d0),I(.3,2.95,d0)],None,BIANCO)
SH=Fr(SF(.3,0,-d1),SF(7.7,0,-d1))
for a0,a1 in ((.2,2.9),(4.5,7.2)):
    for z in (.5,1.05,1.6,2.15): box(SH,'wood',a0,a1,z,z+.045,0,.36,(1.5,1.5,1.5),back=True)
    for a in (a0,(a0+a1)/2,a1-.05): box(SH,'wood',a,a+.05,0,2.5,0,.36,(1.3,1.3,1.3))
box(SH,'wood',2.6,4.8,0,.95,1.1,1.65,(1.4,1.4,1.4),back=True); box(SH,'trim',2.5,4.9,.95,1.01,1.05,1.7,(1.3,1.25,1.15),back=True)
for a0,a1 in ((.35,2.75),(4.65,7.05)): box(SH,'wood',a0,a1,.5,.56,2.75,3.3,(1.5,1.5,1.5),back=True)
box(SF,'trim',3.2,4.8,0,.12,0,.35)

for i in range(-9,9):
    for j in range(6,11): quad('paving',[(i,2*j,0),(i+1,2*j,0),(i+1,2*j+2,0),(i,2*j+2,0)])
pot(-8.3,20.6,1.2,2); pot(8.3,20.4,1.2,2)
def ivy(F,s0,s1,z0,z1,n):
    for _ in range(n):
        t=R(0,1)**.8; s=(s0+s1)/2+(s1-s0)/2*math.sin(R(0,6.28))*(.35+.65*(1-abs(t*1.4-.7))); leaf(F(s,z0+(z1-z0)*t,R(.02,.13)),R(.05,.1),random.choice(LEAF))
ivy(SF,-.25,.35,0,6.8,520)
# fili di luci sulla piazza
BULBS=[]
for A,B in (((-8.9,18.4,5.5),(8.9,19.2,5.4)),((8.9,20.4,5.3),(-8.9,20.9,5.35))):
    A,B=V(A),V(B); n=17; pr=None
    for i in range(n*2+1):
        k=i/(n*2); p=A.lerp(B,k); p.z-=1.0*(1-(2*k-1)**2)
        if pr is not None:
            u=(p-pr).normalized(); w=V((0,0,.012)); quad('metal',[pr-w,p-w,p+w,pr+w]); quad('metal',[p-w,pr-w,pr+w,p+w])
        if i%2: BULBS.append(p-V((0,0,.1)))
        pr=p
for b in BULBS:
    for k in range(6):
        t,t2=k*1.0472,(k+1)*1.0472; r=.055; a=b+V((math.cos(t)*r,math.sin(t)*r,0)); c=b+V((math.cos(t2)*r,math.sin(t2)*r,0)); quad('bulb',[a,c,b+V((0,0,.08))]); quad('bulb',[c,a,b-V((0,0,.07))])
# ---------- oggetti Blender
import os
objs={}
def material(k):
    m=bpy.data.materials.new(k); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=.85
    att=nt.nodes.new('ShaderNodeVertexColor'); att.layer_name='Col'
    src={'floor':'wood','roof2':'roof'}.get(k,k)
    if os.path.exists(f'tex/{src}.webp'):
        t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(os.path.abspath(f'tex/{src}.webp')); u=nt.nodes.new('ShaderNodeUVMap'); u.uv_map='UVMap'; nt.links.new(u.outputs[0],t.inputs[0])
        x=nt.nodes.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[0].default_value=1; nt.links.new(t.outputs[0],x.inputs[6]); nt.links.new(att.outputs[0],x.inputs[7]); nt.links.new(x.outputs[2],b.inputs['Base Color'])
    elif k=='leaf': nt.links.new(att.outputs[0],b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value={'metal':(.03,.03,.035,1),'glass':(.04,.05,.06,1)}.get(k,(.8,.7,.5,1))
    return m
for k,d in M.items():
    me=bpy.data.meshes.new(k); me.from_pydata(d['v'],[],d['f']); uv=me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv',np.array(d['uv'],np.float32).ravel()); ca=me.color_attributes.new('Col','FLOAT_COLOR','CORNER'); ca.data.foreach_set('color',np.array(d['c'],np.float32).ravel()); me.materials.append(material(k)); o=bpy.data.objects.new(k,me); S.collection.objects.link(o); objs[k]=o; print('MESH',k,len(d['f']))
BIG=['paving','plaster','stone','roof','floor','glass']
stat=[objs[k] for k in BIG]
bpy.ops.object.select_all(action='DESELECT')
for o in stat: o.select_set(True)
bpy.context.view_layer.objects.active=stat[0]; bpy.ops.object.join(); st=bpy.context.object; st.name='static'
bpy.ops.object.select_all(action='DESELECT'); DET=[objs[k] for k in ('wood','shutter','trim','metal','roof2','leaf')]
for o in DET: o.select_set(True)
bpy.context.view_layer.objects.active=DET[0]; bpy.ops.object.join(); bpy.context.object.name='detail'
import json; json.dump(dict(bulbs=[list(b) for b in BULBS],lamps=[list(b) for b in LAMPS]),open('lights.json','w'))
objs_occ=None
me=bpy.data.meshes.new('occ'); me.from_pydata([(-9.5,3,0),(9.5,3,0),(9.5,3,7.4),(-9.5,3,7.4)],[],[(0,1,2,3)]); oc=bpy.data.objects.new('occ',me); S.collection.objects.link(oc); oc.visible_diffuse=False

w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; nt=w.node_tree; bg=nt.nodes['Background']; tc=nt.nodes.new('ShaderNodeTexCoord'); sx=nt.nodes.new('ShaderNodeSeparateXYZ'); cr=nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(tc.outputs['Generated'],sx.inputs[0]); nt.links.new(sx.outputs[2],cr.inputs[0]); nt.links.new(cr.outputs[0],bg.inputs[0])
e=cr.color_ramp.elements; e[0].position=0; e[0].color=(1,.55,.28,1); e[1].position=1; e[1].color=(.20,.34,.70,1); x=cr.color_ramp.elements.new(.25); x.color=(.75,.58,.55,1)
sun=bpy.data.objects.new('sun',bpy.data.lights.new('sun','SUN')); S.collection.objects.link(sun); sun.data.energy=6; sun.data.color=(1,.66,.36); sun.data.angle=.03; sun.rotation_euler=V((.62,.55,-.50)).to_track_quat('-Z','Y').to_euler()
def pl(n,p,e,r=.06):
    l=bpy.data.lights.new('p','POINT'); l.energy=e; l.color=(1,1,1); l.shadow_soft_size=r; o=bpy.data.objects.new(n,l); o.location=p; S.collection.objects.link(o)
for i,b in enumerate(BULBS):
    if i%2==0: pl('L_str',b-V((0,0,.12)),17)
for b in LAMPS: pl('L_ext',b-V((0,0,.25)),42)
for s in (1.4,3,5,6.6): pl('L_ext',SF(s,4.15,.75),17,.05)
for s in (1.6,4,6.4): pl('L_int',SF(s,2.6,-1.5),80,.25)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/town2.blend')
