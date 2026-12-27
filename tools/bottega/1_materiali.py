import numpy as np,cv2
from PIL import Image
rng=np.random.default_rng(5)
def noise(n,cells,seed=0,oct=4,ax=1,ay=1):
    r=np.random.default_rng(seed); out=np.zeros((n,n),np.float32); amp=1;tot=0
    for o in range(oct):
        cx,cy=int(cells*ax*2**o),int(cells*ay*2**o)
        if max(cx,cy)>n: break
        g=r.random((cy,cx)).astype(np.float32); g=np.pad(g,((3,3),(3,3)),mode='wrap')
        s=cv2.resize(g,(int((cx+6)*n/cx),int((cy+6)*n/cy)),interpolation=cv2.INTER_CUBIC); ox,oy=int(3*n/cx),int(3*n/cy)
        out+=amp*s[oy:oy+n,ox:ox+n]; tot+=amp; amp*=.5
    return out/tot
def blur(a,s): 
    p=int(s*4)+1; return cv2.GaussianBlur(np.pad(a,p,mode='wrap'),(0,0),s)[p:-p,p:-p]
def save(name,col,h,strength,size=1024,ns=512,q=84):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*strength; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*strength
    nn=np.dstack([-dx,dy,np.ones_like(h)]); nn/=np.linalg.norm(nn,axis=2,keepdims=True)
    Image.fromarray(np.clip(col*255,0,255).astype(np.uint8)).resize((size,size),Image.LANCZOS).save(f'tex/{name}.webp',quality=q)
    Image.fromarray(((nn*.5+.5)*255).astype(np.uint8)).resize((ns,ns),Image.LANCZOS).save(f'tex/{name}_n.webp',quality=88)
def rgb(*c): return np.array(c,np.float32)
def slabs(n,rows,minw,maxw,gap,seed,warp=5):
    """corsi di pietre: id, distanza dal bordo"""
    r=np.random.default_rng(seed); ids=np.zeros((n,n),np.float32); dist=np.zeros((n,n),np.float32)
    wx=(noise(n,8,seed+1,4)-.5)*warp*2; wy=(noise(n,8,seed+2,4)-.5)*warp*2
    Y,X=np.mgrid[0:n,0:n].astype(np.float32); X=(X+wx)%n; Y=(Y+wy)%n
    hs=r.uniform(.8,1.2,rows); ye=np.concatenate([[0],np.cumsum(hs/hs.sum()*n)]); k=0
    for i in range(rows):
        w=[]; 
        while sum(w)<n: w.append(r.uniform(minw,maxw)*n)
        w=np.array(w)/sum(w)*n; xe=np.concatenate([[0],np.cumsum(w)]); off=r.uniform(0,n)
        m=(Y>=ye[i])&(Y<ye[i+1]); xx=(X+off)%n
        for j in range(len(w)):
            mm=m&(xx>=xe[j])&(xx<xe[j+1]); k+=1; ids[mm]=k
            dist[mm]=np.minimum(np.minimum(xx-xe[j],xe[j+1]-xx),np.minimum(Y-ye[i],ye[i+1]-Y))[mm]
    v=np.random.default_rng(seed+9).random((k+1,3)).astype(np.float32)[ids.astype(int)]
    edge=np.clip((dist-gap)/(gap*2.2),0,1); return v,edge
N=1024
# lastricato in pietra serena
v,e=slabs(N,7,.16,.36,3.2,1,6); fine=noise(N,64,3,4); big=noise(N,3,4,4)
h=e*.9+(v[...,0]-.5)*.35*e+fine*.22+noise(N,14,8,4)*.35*e
c=rgb(.47,.45,.42)*(.72+.42*v[...,1:2])*(1+(v[...,2:3]-.5)*rgb(.16,.03,-.12)); c=c*(.8+.4*fine[...,None])*(.78+.44*big[...,None]); c=c*(.42+.58*e[...,None]); save('paving',c,h,5)
# intonaco: chiaro, il colore arriva dalla casa
b=noise(N,3,11,6); f=noise(N,90,12,3); st=noise(N,5,13,5,3,.6); cr=np.abs(noise(N,6,14,5)-.5); crack=np.clip(1-cr/.006,0,1)*(noise(N,3,15,3)>.56)
c=np.ones((N,N,3),np.float32)*(.74+.34*b+.10*(f-.5)-.26*np.clip(st-.55,0,1))[...,None]; c*=1-.35*crack[...,None]; save('plaster',np.clip(c,0,1),f*.35+noise(N,24,16,4)*.7-crack*.5,4,q=80)
# muro in pietra
v,e=slabs(N,9,.1,.26,4,21,16); fine=noise(N,50,23,4)
c=(rgb(.62,.53,.41)*(.66+.5*v[...,1:2])*(1+(v[...,2:3]-.5)*rgb(.1,0,-.2)))*(.72+.5*fine[...,None]); c=c*e[...,None]+rgb(.55,.49,.40)*(.8+.3*fine[...,None])*(1-e[...,None])
save('stone',c,e*1.2+fine*.5+v[...,0]*.4*e,6)
# coppi: 8 colonne x 5 file (tegole a canale)
Y,X=np.mgrid[0:N,0:N].astype(np.float32)/N; u=X*8; cu=np.abs(np.sin(np.pi*u)); row=Y*5; fr=row%1; r=np.random.default_rng(31); ids=(np.floor(u)%8+8*np.floor(row)).astype(int); vv=r.random((64,3)).astype(np.float32)[ids%64]
f=noise(N,50,33,4); lich=np.clip(noise(N,7,34,5)-.55,0,1)*3
c=rgb(.66,.36,.23)*(.62+.6*vv[...,0:1])*(1+(vv[...,1:2]-.5)*rgb(.1,.25,.3))*(.7+.55*f[...,None])*(.35+.65*cu[...,None]**.6)*(.55+.45*np.clip(fr*7,0,1))[...,None]
c=c*(1-lich[...,None]*.5)+rgb(.5,.47,.36)*lich[...,None]*.4; save('roof',c,cu*2.2+fr*.9+f*.2,7,size=512,ns=512)
# legno verticale, persiane, pietra liscia
g=noise(N,4,41,6,16,1); pl=np.floor(X*6); pv=np.random.default_rng(4).random(6).astype(np.float32)[pl.astype(int)%6]; gp=np.clip(np.minimum((X*6)%1,1-(X*6)%1)*22,0,1)
save('wood',np.clip((rgb(.36,.22,.13)*(.6+.5*pv[...,None])*(.5+g[...,None]))*(.35+.65*gp[...,None]),0,1),gp+g*.6,4,size=512,ns=256)
l=(Y*12)%1; fr_=((X<.1)|(X>.9)|(Y<.035)|(Y>.965)|(np.abs(Y-.5)<.02)).astype(np.float32); lh=np.where(fr_>0,1.3,l); sh=np.where(fr_>0,1.,.38+.62*np.clip(l*1.35,0,1)); g=noise(N,5,45,5,1,8)
save('shutter',(np.ones((N,N,3),np.float32)*(sh*(.72+.42*g))[...,None]),blur(lh,1.2),4,size=512,ns=512)
f=noise(N,40,51,4); save('trim',np.clip(rgb(.60,.57,.52)*(.66+.36*noise(N,4,52,5)[...,None]+.3*f[...,None]),0,1),f*.6,3,size=512,ns=256)
prev=np.hstack([np.array(Image.open(f'tex/{n}.webp').convert('RGB').resize((400,400))) for n in ['paving','plaster','stone','roof','wood','shutter','trim']]); Image.fromarray(prev).save('prev.png')
