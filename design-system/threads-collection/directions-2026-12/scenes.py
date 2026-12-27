import sys, math, random
from kit import *
import bmesh
what,out=sys.argv[1],sys.argv[2]
draft=len(sys.argv)>3
S=16 if draft else 96
K=.5 if draft else 1
R=math.radians

def printcard(image,loc,rot,w=2.0,h=2.5,curl=.05):
    """A thick, slightly curled photo print with a white edge."""
    e=empty(loc,rot)
    n=14; t=.035
    def z(x): return curl*((x/(w/2))**2)
    def sheet(ww,hh,oy,off,image=None):
        me=bpy.data.meshes.new('s'); vs=[];fs=[]
        for i in range(n+1):
            x=-ww/2+ww*i/n
            vs+=[(x,oy-hh/2,z(x)+off),(x,oy+hh/2,z(x)+off)]
        for i in range(n): a=2*i; fs.append((a,a+2,a+3,a+1))
        me.from_pydata(vs,[],fs); uv=me.uv_layers.new()
        if image:
            img=bpy.data.images.load(image,check_existing=True); ia=img.size[0]/img.size[1]; a=ww/hh
            du=min(1,a/ia)/2; dv=min(1,ia/a)/2
            for l in me.loops:
                v=me.vertices[l.vertex_index].co; uv.data[l.index].uv=(.5+(v.x/(ww/2))*du,.5+((v.y-oy)/(hh/2))*dv)
        o=bpy.data.objects.new('s',me); bpy.context.collection.objects.link(o); o.parent=e; smooth(o); return o
    base=sheet(w,h,0,0); so=base.modifiers.new('t','SOLIDIFY'); so.thickness=t
    b=base.modifiers.new('b','BEVEL'); b.width=.01; b.segments=2
    base.data.materials.append(mat('#FBF7EE',.55))
    pic=sheet(w-.24,h-.62,.19,.004,MOCK+image); pic.data.materials.append(mat('#ffffff',.22,image=MOCK+image,coat=.4))
    return e

def ribbon(loc,rot,w=.34,l=1.5,color='#C4485C'):
    me=bpy.data.meshes.new('r'); n=20; vs=[];fs=[]
    for i in range(n+1):
        t=i/n; y=-l*t; zz=.10*math.sin(t*math.pi*1.4)+.02
        vs+=[(-w/2,y+(0 if i<n else -.12),zz),(0,y,zz),(w/2,y+(0 if i<n else -.12),zz)]
    for i in range(n):
        a=3*i; fs+=[(a,a+3,a+4,a+1),(a+1,a+4,a+5,a+2)]
    me.from_pydata(vs,[],fs); o=bpy.data.objects.new('r',me); bpy.context.collection.objects.link(o)
    o.location=loc;o.rotation_euler=rot; smooth(o); s=o.modifiers.new('t','SOLIDIFY'); s.thickness=.03; me.materials.append(mat(color,.6)); return o

def cyl(r,d,loc,m,rot=(0,0,0),bevel=.03,v=64,parent=None):
    bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=d,location=loc,rotation=rot,vertices=v); o=bpy.context.object
    b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=4; b.limit_method='ANGLE'
    smooth(o); w=o.modifiers.new('wn','WEIGHTED_NORMAL'); o.data.materials.append(m)
    if parent:o.parent=parent
    return o
def ball(r,loc,m,scale=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r,location=loc,segments=48,ring_count=24); o=bpy.context.object; o.scale=scale; smooth(o); o.data.materials.append(m); return o
def torus(R_,r,loc,m,rot=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R_,minor_radius=r,location=loc,rotation=rot,major_segments=64,minor_segments=24); o=bpy.context.object; smooth(o); o.data.materials.append(m); return o
def studio(e=1):
    light('AREA',(-2.5,-2.5,7),430*e,5,'#FFF1DC'); light('AREA',(5,-2,3),90*e,4,'#CFE0FF')
    world('#ffffff',.5)

if what=='prints':       # A: empty state / hero
    reset(int(1100*K),int(900*K),S)
    printcard('food.png',(-1.15,.1,.05),(0,0,R(16)))
    printcard('stage.png',(1.2,.25,.16),(R(2),R(-3),R(-14)))
    printcard('mountain.png',(.05,-.1,.36),(R(3),R(2),R(-3)))
    ribbon((.62,1.28,.44),(0,0,R(-6)))
    catcher(); light('AREA',(-4,3,6),700,1.6,'#FFEBD0'); light('AREA',(5,-4,5),120,4,'#D5E3FF'); world('#ffffff',.55)
    camera((.0,-5.6,6.6),(0,.0,.1),50)
elif what=='done':       # A: everything sorted — a tied stack
    reset(int(1100*K),int(900*K),S)
    random.seed(4)
    for i,im in enumerate(['cafe.png','sea.png','cake.png','idol.png','meme.png','mountain.png']):
        printcard(im,(random.uniform(-.05,.05),random.uniform(-.05,.05),.05+i*.1),(0,0,R(random.uniform(-4,4)+8)),curl=.012)
    m=mat('#C4485C',.6)
    box((.2,2.72,.72),(0,0,.32),(0,0,R(8)),m,.03); box((2.2,.2,.72),(0,-.1,.325),(0,0,R(8)),m,.03)
    for s in (-1,1):
        t=torus(.26,.07,(s*.27,-.1,.78),m,(R(70),0,R(s*25))); t.scale=(1.15,.7,1)
    ball(.13,(0,-.1,.76),m)
    catcher(); light('AREA',(-4,3,6),700,1.6,'#FFEBD0'); light('AREA',(5,-4,5),120,4,'#D5E3FF'); world('#ffffff',.55)
    camera((.8,-5.4,5.2),(0,.05,.25),54)
elif what=='lightbox':   # B: slides on a light table
    reset(int(1200*K),int(1500*K),S,False)
    world('#1A120B',.25)
    box((7.4,9.4,.5),(0,0,-.3),(0,0,0),mat('#1b1917',.45),.12)
    p=box((6.7,8.7,.06),(0,0,-.03),(0,0,0),mat('#FFF1D8',.6,emit=1.15),.02)
    random.seed(9)
    ims=['stage.png','food.png','mountain.png','idol.png','sea.png','cafe.png','meme.png','cake.png','stage.png','mountain.png','food.png','sea.png']
    k=0
    for r in range(4):
        for c in range(3):
            lift=.0; x=(c-1)*2.12+random.uniform(-.06,.06); y=3.0-r*2.05+random.uniform(-.05,.05)
            rz=R(random.uniform(-3,3)); e=empty((x,y,.05),(0,0,rz))
            if (r,c)==(1,1): e.location=(x,y,.55); e.rotation_euler=(R(14),R(-9),R(5))
            mm=mat('#F4EFE6' if (r+c)%3 else '#2B2724',.5)
            for sx,sy,px,py in ((1.86,.34,0,.76),(1.86,.34,0,-.76),(.3,1.2,-.78,0),(.3,1.2,.78,0)): box((sx,sy,.09),(px,py,0),(0,0,0),mm,.015,e)
            picture(1.28,1.2,0,MOCK+ims[k],e,emit=1.0 if (r,c)!=(1,1) else .9); k+=1
    light('AREA',(-5,4,7),130,2,'#FFD9A8')
    camera((0,-7.6,8.6),(0,-.25,0),44)
elif what.startswith('tag-'):   # C: one object per 大標籤
    reset(int(520*K),int(520*K),S); studio(); catcher()
    t=what[4:]
    cam=((0,-6.2,3.6),(0,0,.95),62)
    if t=='star':    # 追星: a light stick
        g=empty((0,0,0),(0,R(16),0))
        cyl(.3,1.35,(-.18,0,.72),mat('#F4EDE4',.35,coat=.5),(0,R(12),0),.08)
        cyl(.33,.14,(-.03,0,1.42),mat('#C4485C',.35,coat=.5),(0,R(12),0),.04)
        ball(.68,(.13,0,2.05),mat('#F2A3B4',.12,emit=.35,coat=1))
        import mathutils
        me=bpy.data.meshes.new('st'); vs=[(math.sin(i*math.pi/5)*(.34 if i%2==0 else .15),0,math.cos(i*math.pi/5)*(.34 if i%2==0 else .15)) for i in range(10)]
        me.from_pydata(vs,[],[tuple(range(10))]); o=bpy.data.objects.new('st',me); bpy.context.collection.objects.link(o); o.location=(.13,-.68,2.05); o.rotation_euler=(R(-8),0,R(0))
        s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.12; b=o.modifiers.new('b','BEVEL'); b.width=.03;b.segments=3; me.materials.append(mat('#FFF6E8',.35,emit=.25))
    if t=='life':    # 生活: a mug
        m=mat('#7FA35A',.3,coat=.6)
        bpy.ops.mesh.primitive_cylinder_add(radius=.85,depth=1.6,location=(-.15,0,.82),vertices=96); o=bpy.context.object
        bm=bmesh.new(); bm.from_mesh(o.data); top=max(bm.faces,key=lambda f:f.calc_center_median().z); bmesh.ops.inset_region(bm,faces=[top],thickness=.12); bmesh.ops.translate(bm,verts=top.verts,vec=(0,0,-1.3)); bm.to_mesh(o.data)
        b=o.modifiers.new('b','BEVEL'); b.width=.055;b.segments=5;b.limit_method='ANGLE'; smooth(o); o.modifiers.new('w','WEIGHTED_NORMAL'); o.data.materials.append(m)
        torus(.46,.12,(.82,0,.85),m,(R(90),0,0)); cyl(.76,.02,(-.15,0,1.36),mat('#5A3420',.6),bevel=.005)
    if t=='food':    # 美食: a bowl of noodles with an egg
        m=mat('#D9793A',.3,coat=.6)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1.15,location=(0,0,1.2),segments=96,ring_count=48); o=bpy.context.object
        bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z>.02],context='VERTS'); bm.to_mesh(o.data); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.09; b=o.modifiers.new('b','BEVEL'); b.width=.035;b.segments=4;b.limit_method='ANGLE'; smooth(o); o.data.materials.append(m)
        cyl(.45,.16,(0,0,.09),m,bevel=.04); cyl(1.03,.05,(0,0,1.05),mat('#E9B45F',.2,coat=1),bevel=.01)
        random.seed(2)
        for i in range(16): torus(random.uniform(.25,.62),.045,(random.uniform(-.2,.2),random.uniform(-.2,.2),1.08+i*.006),mat('#F7DFA2',.4),(R(random.uniform(-7,7)),R(random.uniform(-7,7)),0))
        ball(.36,(-.38,-.25,1.17),mat('#FFFDF6',.3),(1,.85,.45)); ball(.17,(-.38,-.27,1.29),mat('#F39A1E',.2,coat=1),(1,.9,.55))
        for i,a in enumerate((8,14)): cyl(.035,2.5,(.62+i*.13,.1,1.75),mat('#3A2A20',.4),(R(35),R(-28-a*.2),0),.01)
        for i in range(7): ball(.05,(random.uniform(.0,.6),random.uniform(-.6,-.1),1.2),mat('#6B8E47',.5))
    if t=='trip':    # 旅遊: a suitcase
        m=mat('#4C82B4',.35,coat=.5); g=mat('#2A5780',.4); L=mat('#EADCC3',.5)
        box((1.75,.72,1.45),(0,0,.92),(0,0,R(14)),m,.16)
        e=empty((0,0,.92),(0,0,R(14)))
        for x in (-.5,.5): box((.16,.76,1.49),(x,0,0),(0,0,0),g,.05,e)
        for x in (-.28,.28): cyl(.045,.34,(x,0,.86),mat('#C9C3B8',.25,metal=.9),parent=e,bevel=.01)
        box((.72,.16,.13),(0,0,1.05),(0,0,0),g,.06,e)
        for x in (-.6,.6): cyl(.12,.1,(x,-.2,-.8),mat('#2B2724',.5),(R(90),0,0),.03,parent=e)
        box((.42,.03,.3),(0,-.375,.1),(0,R(-8),0),L,.02,e); ball(.09,(0,-.4,.1),mat('#C4485C',.5),(1,.3,1)).parent=e
    if t=='meme':    # 梗圖: a speech bubble pulling a face
        m=mat('#8763AF',.35,coat=.5)
        box((1.9,.62,1.45),(0,0,1.25),(0,0,R(-10)),m,.3)
        e=empty((0,0,1.25),(0,0,R(-10)))
        bpy.ops.mesh.primitive_cone_add(radius1=.3,depth=.7,location=(-.5,0,-.85),rotation=(R(180),R(24),0)); c=bpy.context.object; b=c.modifiers.new('b','BEVEL'); b.width=.06;b.segments=4; smooth(c); c.data.materials.append(m); c.parent=e
        w=mat('#FFFDF6',.3,coat=.6); k=mat('#1E1D1A',.3)
        for x,r in ((-.36,.27),(.36,.2)):
            q=ball(r,(x,-.3,.18),w,(1,.4,1)); q.parent=e; q=ball(r*.42,(x+.05,-.3-r*.38,.14),k,(1,.5,1)); q.parent=e
        q=torus(.24,.05,(.05,-.32,-.34),k,(R(90),0,0)); q.scale=(1.3,.6,1); q.parent=e
    camera(*cam)
render(out)
