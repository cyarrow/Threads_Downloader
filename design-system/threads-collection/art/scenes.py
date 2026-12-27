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
    ink=mat('#2B2724',.4); cream=mat('#FBF7EE',.45); rose=mat('#C4485C',.4,coat=.4)
    def tilted(z=0,deg=0,x=0): return empty((x,0,z),(0,0,R(deg)))
    def extrude(pts,th,loc,m,rot=(0,0,0),bev=.05,parent=None):
        me=bpy.data.meshes.new('x'); me.from_pydata([(x,0,z) for x,z in pts],[],[tuple(range(len(pts)))])
        o=bpy.data.objects.new('x',me); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=rot
        q=o.modifiers.new('s','SOLIDIFY'); q.thickness=th; q.offset=0; b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=5; b.limit_method='ANGLE'
        smooth(o); o.modifiers.new('w','WEIGHTED_NORMAL'); me.materials.append(m)
        if parent: o.parent=parent
        return o
    def put(o,e): o.parent=e; return o
    if t=='book':    # 閱讀
        for i,(c,w,a) in enumerate((('#3F8C80',1.75,6),('#C9692B',1.55,-9),('#5864B4',1.6,3))):
            e=empty((0,0,.24+i*.46),(0,0,R(a))); box((w,1.15,.4),(0,0,0),(0,0,0),mat(c,.45,coat=.2),.05,e); box((w-.05,1.1,.29),(.06,-.05,0),(0,0,0),cream,.02,e); 
        ribbon((.35,-.55,1.42),(R(75),0,0),.16,.62)
    if t=='music':   # 音樂: headphones
        m=mat('#5864B4',.35,coat=.6)
        bpy.ops.mesh.primitive_torus_add(major_radius=.86,minor_radius=.1,location=(0,0,1.15),rotation=(R(90),0,0),major_segments=96,minor_segments=24); o=bpy.context.object
        bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.y<-.25],context='VERTS'); bm.to_mesh(o.data); smooth(o); o.data.materials.append(m)
        for sx in (-1,1):
            cyl(.44,.26,(sx*.86,0,.72),m,(0,R(90),0),.09); cyl(.38,.2,(sx*.7,0,.72),ink,(0,R(90),0),.09); cyl(.2,.05,(sx*1.0,0,.72),mat('#E9C9A0',.3,metal=.4),(0,R(90),0),.02)
    if t=='pet':     # 寵物: a cat
        m=mat('#E0A35C',.55); w=mat('#FFF7EA',.5); p=mat('#E58F92',.5)
        ball(.98,(0,0,1.02),m,(1.08,.8,.92))
        for sx in (-1,1):
            bpy.ops.mesh.primitive_cone_add(radius1=.36,radius2=.04,depth=.62,location=(sx*.58,0,1.84),rotation=(0,R(sx*18),0),vertices=48); c=bpy.context.object; smooth(c); b=c.modifiers.new('b','BEVEL'); b.width=.04;b.segments=3; c.data.materials.append(m)
            ball(.115,(sx*.37,-.75,1.14),ink,(1,.5,1.2)); ball(.035,(sx*.37-.03,-.82,1.2),w); ball(.22,(sx*.16,-.72,.8),w,(1,.55,.75))
            for k in (-1,0,1): cyl(.012,.6,(sx*.82,-.62,.82+k*.1),ink,(0,R(90+sx*k*9),R(sx*12)),0)
        ball(.075,(0,-.86,.92),p,(1.3,.6,.8))
    if t=='wear':    # 穿搭: a T-shirt
        P=[(-.62,0),(.62,0),(.62,1.12),(.98,.86),(1.28,1.28),(.62,1.86),(.3,1.9),(.16,1.76),(0,1.71),(-.16,1.76),(-.3,1.9),(-.62,1.86),(-1.28,1.28),(-.98,.86),(-.62,1.12)]
        extrude(P,.34,(0,0,.08),mat('#3F8C80',.7),(0,0,R(-12)),.09); 
        e=tilted(1.0,-12); me=extrude([(-.26,.0),(0,-.26),(.26,0),(.26,.12),(.14,.22),(0,.12),(-.14,.22),(-.26,.12)],.06,(0,-.19,.12),rose,bev=.02,parent=e)
    if t=='photo':   # 攝影: a camera
        e=tilted(0,14); box((2.0,.62,1.2),(0,0,.66),(0,0,0),ink,.12,e); box((2.02,.64,.42),(0,0,1.12),(0,0,0),mat('#D9CDB8',.35,metal=.5),.08,e); box((.62,.5,.28),(0,0,1.42),(0,0,0),mat('#D9CDB8',.35,metal=.5),.07,e)
        put(cyl(.52,.42,(0,-.44,.7),ink,(R(90),0,0),.05),e); put(cyl(.4,.08,(0,-.66,.7),mat('#1B3A57',.05,coat=1),(R(90),0,0),.03),e); put(ball(.09,(-.14,-.7,.85),mat('#ffffff',.2,emit=.6),(1,.3,1)),e)
        put(cyl(.13,.12,(-.7,0,1.4),rose,bevel=.03),e); put(ball(.09,(.72,-.32,1.14),mat('#F39A1E',.2,emit=.3),(1,.4,1)),e)
    if t=='game':    # 遊戲: a controller
        m=mat('#8763AF',.35,coat=.5); e=empty((0,0,.95),(R(-28),0,R(-8)))
        box((1.7,.42,.95),(0,0,.1),(0,0,0),m,.2,e)
        for sx in (-1,1): put(ball(.5,(sx*.78,0,-.18),m,(.85,.55,1.15)),e)
        box((.46,.1,.15),(-.52,-.24,.22),(0,0,0),ink,.03,e); box((.15,.1,.46),(-.52,-.24,.22),(0,0,0),ink,.03,e)
        for x,z,c in ((.52,.4,'#F2C14E'),(.52,.04,'#7FA35A'),(.34,.22,'#4C82B4'),(.7,.22,'#C4485C')): put(ball(.1,(x,-.23,z),mat(c,.25,coat=1),(1,.6,1)),e)
        for sx in (-1,1): put(cyl(.16,.16,(sx*.24,-.26,-.14),ink,(R(90),0,0),.05),e)
    if t=='plant':   # 居家: a potted plant
        bpy.ops.mesh.primitive_cone_add(radius1=.48,radius2=.68,depth=.85,location=(0,0,.45),vertices=96); o=bpy.context.object; b=o.modifiers.new('b','BEVEL'); b.width=.05;b.segments=4;b.limit_method='ANGLE'; smooth(o); o.modifiers.new('w','WEIGHTED_NORMAL'); o.data.materials.append(mat('#C9692B',.6)); cyl(.74,.2,(0,0,.88),mat('#C9692B',.6),bevel=.04); cyl(.62,.03,(0,0,.98),mat('#4A3324',.9),bevel=0)
        g=[mat('#6B8E47',.5),mat('#4F7A3C',.5)]
        for i in range(9):
            a=i*2.4; k=.35+.45*((i%3)/2); L=ball(.42,(0,0,0),g[i%2],(.42,.13,1)); L.location=(math.cos(a)*k*.55,math.sin(a)*k*.55,1.5+.18*(2-i%3)); L.rotation_euler=(0,R(18+k*38),a)
    if t=='work':    # 工作: a laptop
        e=tilted(0,14); g=mat('#C9C5BC',.35,metal=.6); box((2.1,1.35,.1),(0,-.1,.08),(0,0,0),g,.04,e); box((1.8,.68,.02),(0,.08,.135),(0,0,0),ink,.01,e); box((.56,.34,.02),(0,-.52,.135),(0,0,0),mat('#AAA59B',.4),.01,e)
        s2=empty((0,.58,.12),(R(-14),0,0)); s2.parent=e; box((2.1,.08,1.36),(0,0,.7),(0,0,0),g,.04,s2); box((1.92,.02,1.18),(0,-.05,.7),(0,0,0),mat('#2A5780',.25,emit=.25),.01,s2)
        for i,(w,c) in enumerate(((.9,'#F6E9D2'),(1.2,'#E9C9A0'),(.6,'#F2A3B4'))): box((w,.02,.1),(-.75+w/2,-.07,1.0-i*.24),(0,0,0),mat(c,.4,emit=.4),.01,s2)
    if t=='heart':   # 喜歡
        P=[]
        for i in range(64):
            a=i/64*2*math.pi; P.append((.062*16*math.sin(a)**3,.062*(13*math.cos(a)-5*math.cos(2*a)-2*math.cos(3*a)-math.cos(4*a))))
        extrude(P,.5,(0,0,1.12),mat('#C4485C',.25,coat=.8),(0,0,R(-14)),.2)
    if t=='gift':    # 禮物／購物
        m=mat('#E9B45F',.5); e=tilted(0,18); box((1.5,1.3,1.0),(0,0,.52),(0,0,0),m,.05,e); box((1.62,1.42,.3),(0,0,1.12),(0,0,0),m,.05,e); box((.26,1.45,1.29),(0,0,.64),(0,0,0),rose,.02,e); box((1.65,.26,1.29),(0,0,.64),(0,0,0),rose,.02,e)
        for sx in (-1,1): q=torus(.27,.085,(sx*.28,0,1.46),rose,(R(90),R(sx*28),0)); q.scale=(1.2,.72,1.3); q.parent=e
        put(ball(.13,(0,0,1.38),rose),e)
    if t=='sport':   # 運動: a basketball
        ball(1.0,(0,0,1.0),mat('#D9793A',.65)); k=mat('#3A2419',.6)
        for r in ((0,0,0),(R(90),0,R(20)),(R(90),0,R(110))): torus(.995,.022,(0,0,1.0),k,r)
        for sx in (-1,1): q=torus(.72,.022,(0,0,1.0),k,(R(90),0,R(110))); q.location=(sx*.69*math.sin(R(110)),sx*-.69*math.cos(R(110)),1.0)
    if t=='tag':     # any other tag: a paper luggage tag
        e=empty((0,0,1.02),(R(-6),R(-16),R(-8))); extrude([(-.62,-.95),(.62,-.95),(.62,.55),(.3,.95),(-.3,.95),(-.62,.55)],.13,(0,0,0),mat('#EAD9B8',.7),bev=.05,parent=e)
        put(torus(.13,.045,(0,-.07,.66),mat('#B98B4A',.3,metal=.7),(R(90),0,0)),e)
        for i,w in enumerate((.8,.8,.5)): box((w,.03,.07),(-.4+w/2,-.075,.18-i*.28),(0,0,0),mat('#8F7B58',.6),.01,e)
        q=torus(.33,.03,(0,-.02,1.0),rose,(R(90),R(0),0)); q.scale=(.55,1.15,1); q.parent=e
    if t=='box':     # 未分類／nothing found: an open box
        m=mat('#C9A26B',.75); d=mat('#A9844F',.8); e=tilted(0,24)
        for sz,l in (((1.6,.06,.95),(0,-.6,.5)),((1.6,.06,.95),(0,.6,.5)),((.06,1.2,.95),(-.78,0,.5)),((.06,1.2,.95),(.78,0,.5)),((1.6,1.2,.06),(0,0,.05))): box(sz,l,(0,0,0),m,.015,e)
        box((1.58,.05,.5),(0,-.82,1.1),(R(62),0,0),d,.015,e); box((1.58,.05,.5),(0,.82,1.1),(R(-62),0,0),d,.015,e); box((.05,1.18,.5),(-1.0,0,1.1),(0,R(-62),0),d,.015,e); box((.05,1.18,.5),(1.0,0,1.1),(0,R(62),0),d,.015,e)
        box((.3,.02,.5),(0,-.635,.72),(0,0,0),mat('#E8D7B2',.5),.005,e)
    camera(*cam)
if what=='ribbon':   # the bookmark on a 精選 print, seen from straight above
    reset(150,390,S); world('#ffffff',.75); catcher(-.02)
    ribbon((0,.95,.05),(0,0,0),.46,1.75)
    light('AREA',(-3,3,5),260,2.5); light('AREA',(3,-1,6),60,4)
    camera((0,0,10),(0,0,0),ortho=2.3)
render(out)
