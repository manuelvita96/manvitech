import bpy,sys,time,numpy as np
from mathutils import Vector as V
bpy.ops.wm.open_mainfile(filepath='/tmp/town2.blend'); S=bpy.context.scene; N=1024
st=bpy.data.objects['static']; leaf=bpy.data.objects['detail']; sun=bpy.data.objects['sun']; bg=S.world.node_tree.nodes['Background']
S.render.engine='CYCLES'; S.cycles.device='CPU'
bpy.ops.object.select_all(action='DESELECT'); st.select_set(True); bpy.context.view_layer.objects.active=st
uv=st.data.uv_layers.new(name='UVLight'); st.data.uv_layers.active=uv; uv.active_render=False; st.data.uv_layers['UVMap'].active_render=True
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0004,use_unselected=False); bpy.ops.uv.select_all(action='SELECT') if False else None
bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.0016,area_weight=0,scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
a=np.zeros(len(st.data.loops)*2,np.float32); uv.data.foreach_get('uv',a) if False else st.data.uv_layers['UVLight'].data.foreach_get('uv',a); a=a.reshape(-1,2); print('UV',a.min(0),a.max(0),flush=True)
ar=0
for p in st.data.polygons:
    q=a[p.loop_start:p.loop_start+p.loop_total]; x,y=q[:,0],q[:,1]; ar+=abs(np.dot(x,np.roll(y,1))-np.dot(y,np.roll(x,1)))/2
print('COVER',ar,flush=True)
S.cycles.samples=int(sys.argv[1]); S.cycles.use_denoising=False; S.cycles.max_bounces=5; S.cycles.diffuse_bounces=4; S.cycles.sample_clamp_indirect=4
b=S.render.bake; b.use_pass_direct=True; b.use_pass_indirect=True; b.margin=5; b.margin_type='EXTEND'
img=bpy.data.images.new('lm',N,N,float_buffer=True,alpha=True)
for m in st.data.materials:
    t=m.node_tree.nodes.new('ShaderNodeTexImage'); t.image=img; m.node_tree.nodes.active=t

def bake(kind):
    for o in S.objects:
        if o.name.startswith('L_'): o.hide_render=not o.name.startswith('L_'+kind)
    sun.hide_render=kind!='off'; bg.inputs[1].default_value=2.0 if kind=='off' else 0
    t=time.time(); S.cycles.samples=int(sys.argv[1]); bpy.ops.object.select_all(action='DESELECT'); st.select_set(True); bpy.context.view_layer.objects.active=st
    b.use_pass_color=False; b.target='IMAGE_TEXTURES'; bpy.ops.object.bake(type='DIFFUSE'); d=np.zeros(N*N*4,np.float32); img.pixels.foreach_get(d); np.save(f'/tmp/l2_{kind}.npy',d.reshape(N,N,4)[::-1])
    c=leaf.data.color_attributes.new('B_'+kind,'FLOAT_COLOR','CORNER'); leaf.data.color_attributes.active_color=c; S.cycles.samples=160
    bpy.ops.object.select_all(action='DESELECT'); leaf.select_set(True); bpy.context.view_layer.objects.active=leaf; b.target='VERTEX_COLORS'; bpy.ops.object.bake(type='DIFFUSE'); print('BK',kind,time.time()-t,flush=True)
for k in('off','int','ext','str'): bake(k)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/baked2.blend'); print('DONE',flush=True)
