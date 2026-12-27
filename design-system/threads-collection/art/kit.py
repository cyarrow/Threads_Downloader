# Shared Blender helpers. usage: python scene.py <what> <out.png>
import bpy, math, sys
from mathutils import Vector
import os
MOCK=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../app/src/collection/mock/')

def reset(w,h,samples=48,transparent=True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene
    s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=samples
    s.cycles.use_denoising=True
    try: s.cycles.denoiser='OPENIMAGEDENOISE'
    except Exception: pass
    s.cycles.max_bounces=6
    s.render.resolution_x=w; s.render.resolution_y=h
    s.render.film_transparent=transparent
    s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'
    s.view_settings.view_transform='Standard'
    s.world=bpy.data.worlds.new('w'); s.world.use_nodes=True
    return s

def world(color,strength):
    bg=bpy.context.scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value=(*lin(color),1); bg.inputs[1].default_value=strength

def lin(h):
    if isinstance(h,tuple): return h
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)

def mat(color,rough=.5,emit=0,image=None,sss=0,metal=0,coat=0,alpha=1):
    m=bpy.data.materials.new('m'); m.use_nodes=True
    b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*lin(color),1); b.inputs['Roughness'].default_value=rough
    b.inputs['Metallic'].default_value=metal
    if coat: b.inputs['Coat Weight'].default_value=coat
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(.3,.2,.15)
    if alpha<1: b.inputs['Transmission Weight'].default_value=1-alpha
    if image:
        t=m.node_tree.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(image,check_existing=True); t.extension='EXTEND'
        m.node_tree.links.new(t.outputs[0],b.inputs['Base Color'])
        if emit: m.node_tree.links.new(t.outputs[0],b.inputs['Emission Color'])
    elif emit: b.inputs['Emission Color'].default_value=(*lin(color),1)
    if emit: b.inputs['Emission Strength'].default_value=emit
    return m

def box(size,loc=(0,0,0),rot=(0,0,0),m=None,bevel=.02,parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot); o=bpy.context.object
    o.scale=size; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=4
    if m: o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth=True
    if parent: o.parent=parent
    return o

def smooth(o,sub=0):
    for p in o.data.polygons: p.use_smooth=True
    if sub: x=o.modifiers.new('s','SUBSURF'); x.levels=sub; x.render_levels=sub
    return o

def empty(loc=(0,0,0),rot=(0,0,0)):
    o=bpy.data.objects.new('e',None); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=rot; return o

def picture(w,h,z,image,parent,x=0,y=0,emit=0,rough=.35):
    """A flat picture of w×h, image cropped to fill."""
    me=bpy.data.meshes.new('p'); me.from_pydata([(-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0)],[],[(0,1,2,3)])
    img=bpy.data.images.load(image,check_existing=True); ia=img.size[0]/img.size[1]; a=w/h
    du=min(1,a/ia)/2; dv=min(1,ia/a)/2
    uv=me.uv_layers.new()
    for l,(u,v) in zip(uv.data,[(-1,-1),(1,-1),(1,1),(-1,1)]): l.uv=(.5+u*du,.5+v*dv)
    o=bpy.data.objects.new('p',me); bpy.context.collection.objects.link(o)
    me.materials.append(mat('#ffffff',rough,emit=emit,image=image)); o.location=(x,y,z); o.parent=parent
    return o

def light(kind,loc,energy,size=2,color='#ffffff',target=(0,0,0)):
    d=bpy.data.lights.new('l',kind); d.energy=energy; d.color=lin(color)
    if kind=='AREA': d.size=size
    if kind=='SUN': d.angle=size
    o=bpy.data.objects.new('l',d); bpy.context.collection.objects.link(o); o.location=loc
    o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o

def camera(loc,target,lens=50,ortho=None):
    c=bpy.data.cameras.new('c'); c.lens=lens
    if ortho: c.type='ORTHO'; c.ortho_scale=ortho
    o=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(o); o.location=loc
    o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    bpy.context.scene.camera=o; return o

def catcher(z=0,size=30):
    bpy.ops.mesh.primitive_plane_add(size=size,location=(0,0,z)); o=bpy.context.object; o.is_shadow_catcher=True; return o

def render(path):
    bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True)
