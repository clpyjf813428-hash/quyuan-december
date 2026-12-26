"""December 18 exterior survey. Metres in the local footprint frame. No photo textures."""
from masonry import *
from tangents import correct
sites={'d':(-182.,156.,-6.7),'b':(-56.2257,148.28,-6.7),'art':(18.0768,94.2856,-6.7),'f':(-296.0059,151.2148,-6.7)}
red='b35952'; dark='91443f'; chalk='dfd9cb'; steel='534d4d'; shade='372f30'; pitch=4.06
class Front:
    def __init__(s,a,b):
        s.x,s.y=a; dx,dy=b[0]-s.x,b[1]-s.y;s.L=hypot(dx,dy);s.u=dx/s.L;s.v=dy/s.L;s.angle=atan2(dy,dx)
    def pt(s,i,o,z):return (s.x+s.u*i+s.v*o,s.y+s.v*i-s.u*o,z)
    def box(s,i,o,z,w,b,h,c=red,k='terra',skip=''):
        m.box(*s.pt(i,o,z),w,b,h,c,k,angle=s.angle,skip=skip)
    def span(s,l,r,z,h,c=red,o=-.21,b=.42,k='terra'):
        s.box((l+r)/2,o,z,r-l,b,h,c,k)
    def line(s,a,b,r=.028,c='c5b59d',k='handrail',n=6):
        m.rod(s.pt(*a),s.pt(*b),r,c,k,n)
    def text(s,t,i,o,z,h,g,col='353338',font='arialbd.ttf'):
        m.glyph(t,s.pt(i,o,z),(s.u,s.v,0),h,g,dep=.025,font=font,col=col)
    def medal(s,i,z,label):
        for r,o,c in ((1.03,.014,'713d2e'),(.994,.061,'f0bc57'),(.92,.072,'b88740'),(.888,.084,'efc260')):
            m.rod(s.pt(i,o-.045,z),s.pt(i,o,z),r,c,'metal',16,caps=True)
        s.text(label,i,.087,z+.115,.94,.85,'382e2a')
        s.box(i,.105,z-.518,.79,.026,.051,'674828','detail')
    def ac(s,i,z):
        s.box(i,.22,z,1,.43,.64,'c9bda8','metal')
        s.box(i-.106,.448,z+.055,.68,.012,.53,'655e55','detail')
        for j in range(6):s.box(i-.106,.46,z+.086+j*.084,.667,.032,.029,'d4ccbd','frame','netwb')
        for d in [-.38,.38]:s.box(i+d,.185,z-.07,.06,.53,.07,'89786a','metal')
        s.box(i+.331,.448,z+.41,.202,.008,.065,'507c92','detail')
    def pipe(s,i,h):
        s.line((i,.11,.26),(i,.11,h-.25),.077,'e5d5c5','metal',8)
        s.line((i,.11,h-.25),(i,-.06,h),.086,chalk,'metal',8)
        for z in range(1,int(h),3):s.box(i,.08,z,.19,.228,.05,'947c6f','metal')
    def pane(s,i,z,w,h,n=3):
        glass=rng.choice(['536878','5c6b76','535962','495967','526374','657383'])
        s.box(i,-.255,z,w+.02,.105,h,glass,'glass','newtb')
        for j in range(n+1):
            s.box(i+w*(j/n-.5),-.14,z,.062,.135,h,steel,'frame','nbt')
        for y in (0,h-.565,h-.052):s.box(i,-.131,z+y,w,.12,.055,steel,'frame','nwe')
        s.box(i,-.081,z-.057,w+.18,.28,.072,'814843','trim','n')
        if rng.random()<.52:
            side=rng.choice([-1,1]); q=w/n*rng.uniform(.46,.96)
            s.box(i+side*(w/2-q/2),-.196,z+.072,q,.006,h-.66,rng.choice(['958f87','85848a','9a9da2','b1aaa0']),'inside','nwetb')
    def windows(s,l,r,n,start=0,count=4,service=False,cream=False,slit=False):
        step=(r-l)/n; w=min(step*.61,2.82) if not slit else .77
        for row in range(start,start+count):
            z=row*pitch; sill=1.02 if not slit else .7;h=2.36 if not slit else 2.72
            s.span(l,r,z,sill);s.span(l,r,z+sill+h,pitch-h-sill)
            for j in range(n+1):
                i=l+j*step; left=max(l,i-(step-w)*.5);right=min(r,i+(step-w)*.5)
                s.span(left,right,z+sill,h,'d9b486' if cream and j>0 and j<n else red)
                if j==n:break
                center=i+step/2
                s.pane(center,z+sill,w,h,1 if slit else 3)
                if service and j%4==1 and row>0:s.ac(center,z+.22)
                elif not slit and not cream and row>0 and rng.random()<.043:s.ac(center,z+.21)
        if start==0:
            s.span(l,r,0,.32,dark,.014,.035,'rose')
            if service:
                for j in range(2,n,4):
                    s.pipe(l+step*j,pitch*count+.1)
                    s.box(l+step*j-.47,.032,0,.195,.27,pitch*count,'994843')
    def cap(s,l,r,vent=True,h=4*pitch):
        if vent:
            s.span(l,r,h,.29)
            s.span(l,r,h+.29,.81,'342e31',-.33,.09,'inside')
            for j in range(1,ceil((r-l)/8)):
                s.box(l+(r-l)*j/ceil((r-l)/8),-.17,h+.29,.33,.34,.81,'a34e49')
            s.span(l,r,h+1.1,1.19)
            h+=2.29
        else:
            s.span(l,r,h,.83);h+=.83
        s.span(l,r,h,.103,'813e3b',-.17,.62,'trim')
    def entry(s,l,r,tag=False):
        x=(l+r)/2; w=2.85 if tag else 4.28
        s.span(l,x-w/2,0,pitch);s.span(x+w/2,r,0,pitch)
        s.span(x-w/2,x+w/2,3.52,pitch-3.52)
        s.box(x,-.27,.43,w,.1,3.09,'334349','glass')
        for j in range(5):s.box(x+w*(j/4-.5),-.13,.43,.072,.14,3.06,chalk,'frame')
        for h in (.47,2.97,3.45):s.box(x,-.1,h,w,.13,.074,chalk,'frame')
        for sign in [-1,1]:s.line((x+sign*.128,.018,1.32),(x+sign*.128,.018,2.05),.02,chalk)
        for j in range(3):
            s.box(x,1.18-.205*j,j*.15,w+1.14-j*.28,2.4-.41*j,.15,'ae9382','sand')
            s.box(x,2.38-.41*j,j*.15+.116,w+1.14-j*.28,.08,.037,'d5baaa','rib')
        if tag:
            s.box(x,.024,3.52,w+.08,.21,1.63,'e2ded7','relief')
            s.text('艺术馆',x,.14,4.625,.447,.796,'343134','msyh.ttc')
            s.text('ART',x-.566,.14,3.92,.14,.221);s.text('HALL',x+.443,.14,3.92,.14,.221)
            s.box(x,.154,4.18,w,.07,.027,'83796f','metal')
        else:
            s.box(x,1.03,3.54,w+2.13,2.37,.27,'d2bfa8','sand')
            for a in [-1,1]:s.box(x+a*(w*.5+.74),1.88,0.,.296,.296,3.54,'cfc4b5','sand')
    def stair(s,l,r,h=4*pitch):
        mid=(l+r)/2;w=r-l
        s.box(mid,-4.74,0,w,.23,h,'61534d','inside')
        for x in [l+.068,r-.068]:s.box(x,-2.47,0,.138,4.77,h,'94584d','terra')
        for j in range(4):
            z=j*pitch
            s.box(mid,-.93,z,w,1.49,.223,'d3c1ab','sand')
            s.box(mid,-4,z+pitch*.5,w,1.29,.21,'d9ccbd','sand')
            for k in range(2):
                start=l+.32 if not k else r-.32
                end=r-.32 if not k else l+.32
                dep=-1.77 if not k else -3.08
                for a in range(13):
                    s.box(start+(end-start)*(a+.5)/13,dep,z+.155+k*pitch*.5+a*pitch/26,abs(end-start)/13+.003,1.28,.19,'d6ccc0','trim')
                s.line((start,dep+.61,z+1.11+k*pitch/2),(end,dep+.61,z+1.11+(k+1)*pitch/2),.043,'a19a8d')
                for a in range(0,13,3):
                    y=z+.175+k*pitch/2+a*pitch/26; x=start+(end-start)*a/13
                    s.line((x,dep+.61,y),(x,dep+.61,y+.94),.023)
        s.box(mid,-.099,.1,w,.033,h-.1,'a0bec8','window','nwetb')
        nv=max(3,round(w/1.23))
        for j in range(nv+1):s.box(l+w*j/nv,.004,0,.091,.202,h,chalk,'frame')
        for j in range(13):s.box(mid,.019,j*h/12,w,.18,.085,'ebe5d7','frame')
        s.span(l,r,-.04,.31,dark)
    def cage(s,l,r):
        s.span(l,r,4*pitch,.62)
        s.span(l,r,18.73,.64)
        n=ceil((r-l)/7.5)
        for j in range(n+1):s.box(l+.232+(r-l-.464)*j/n,-.207,16.86,.463,.414,1.87)
def fronts(x,y,X,Y):
    return [Front((x,y),(X,y)),Front((X,y),(X,Y)),Front((X,Y),(x,Y)),Front((x,Y),(x,y))]
def roof(x,y,X,Y,h=4*pitch):
    m.box((x+X)/2,(y+Y)/2,h-.195,X-x-.49,Y-y-.49,.195,'807775','sand')
    for j in range(int((X-x-6)/9)):
        m.box(x+5+9*j,(y+Y)/2,h,.18,Y-y-.74,.035,'a49a8d','trim')
def makeD():
    # Central sun court occupies its own node. Preserve a continuous opening through the north wall.
    a,b,c,d=fronts(-56.9,.9,56.1,17.9)
    for l,r in [(0,31.35),(82.45,113)]:
        a.windows(l,r,7);a.cage(l,r)
    for t in (b,d):t.windows(.12,16.88,3);t.cage(.12,16.88)
    c.span(0,5,0,16.24);c.medal(2.84,13.55,'D');c.stair(5,11.1)
    c.windows(11.1,43,7);c.windows(43,48.15,1,1,3);c.windows(48.15,101.4,12)
    c.stair(101.4,108);c.span(108,113,0,16.24)
    c.cage(0,113)
    roof(-56.9,.9,56.1,17.9)
    for x in [-25.6,25.65]:m.box(x,9,16.2,.32,16.1,.8,red,'terra')
def makeB():
    a,b,c,d=fronts(-41.5,-11.5,41.5,11.5)
    a.windows(0,36,8,service=True);a.entry(36,45);a.windows(36,45,2,1,3)
    a.windows(45,64,4,service=True);a.stair(64,70.7);a.span(70.7,83,0,16.24);a.medal(74.1,13.57,'B')
    # Three riser entrance with an accessible side ramp
    for j in range(32):
        a.box(2.52+40.5+5.45*(j+.5)/32,.779,.0,.172,1.53,.45*(1-j/32),'c2ac98','sand')
    for x in [43.1,44.35,45.6,46.85,48.37]:
        a.line((x,1.51,.44*(48.52-x)/5.45),(x,1.51,.44*(48.52-x)/5.45+.87))
    a.line((43.1,1.51,1.31),(48.51,1.51,.87))
    for side in (b,d):
        side.span(.07,22.93,0,16.24);side.cap(.07,22.93,False)
        side.span(.07,22.93,17.07,1.47)
    c.windows(0,35,8,service=True);c.stair(35,41.6);c.entry(41.6,50);c.windows(41.6,50,2,1,3);c.windows(50,83,8,service=True)
    for side in [a,c]:side.cap(0,83)
    roof(-41.5,-11.5,41.5,11.5)

def makeArt():
    # L perimeter, recessed gallery foyer behind the open portico.
    a,b,c,_=fronts(-33.6,-25.9,49,6.1)
    a.windows(0,25,6,slit=True);a.windows(25,82.6,13,service=True)
    b.windows(.08,31.92,7)
    c.windows(0,46,10,service=True);c.span(46,46.65,0,16.24);c.span(46.65,57.35,pitch,3*pitch);c.span(57.35,67.6,0,16.24)
    for s,l in [(a,82.6),(b,32),(c,67.6)]:s.cap(0,l)
    # True exterior portico; bare sheltered concrete with a coffered underside.
    door=Front((2.35,6.14),(-8.35,6.14))
    door.entry(0,10.7,True)
    for j in range(14):door.box(7.64+j*.21,1.42,0,.043,.04,.78,'8a4942','metal')
    for j in range(5):
        door.box(9.005,1.42,.15+j*.155,2.79,.037,.035,'974345','metal')
    for x in [-18.12,-7.77,2.58]:
        for y in (6.65,16.67):m.box(x,y,0,.64,.64,6.64,'bcad9c','sand')
    m.box(-7.77,11.76,6.57,21.56,11.38,.32,'ded4c5','relief')
    for j in range(9):m.box(-18.12+j*2.5875,11.69,6.22,.216,11.18,.36,chalk,'relief')
    for j in range(5):m.box(-7.77,6.65+j*2.505,6.18,21.35,.212,.397,'e5dbcc','relief')
    for j in range(2):m.box(-7.77,11.57,6.88+j*.72,21.56,11.36,.72,red if j else dark,'terra')
    for j in range(4):m.box(-7.76,17.4+j*.39,.008,21.48+j*.37,.41,.12-.028*j,'c3ad99','sand')
    m.box(-7.77,11.59,.0,21.29,11.32,.126,'cebba5','sand')
    e=Front((-18.6,6.1),(-18.6,59));e.span(0,13,0,16.24);e.windows(13,52.9,9,service=True);e.cap(0,52.9)
    g=Front((-18.6,59),(-33.6,59));g.windows(.07,14.93,3);g.cap(.07,14.93)
    f=Front((-33.6,59),(-33.6,-25.9));f.windows(0,31.9,7);f.stair(31.9,39);f.span(39,50,0,16.24);f.medal(42,13.3,'M');f.windows(50,84.9,8,slit=True);f.cap(0,84.9)
    roof(-33.6,-25.9,49,6.1);roof(-33.6,5.61,-18.6,59)
    # Radial central oculus in a welded red grille
    x=-7.77;y=11.69;h=17.61
    for i in [-10.84,-5.42,5.42,10.84]:
        m.box(x+i,y,h,.31,11.55,.56,'98413b','metal')
        if i>0:m.box(x+i,17.16,8.32,.31,.36,h-8.32,'98413b','metal')
    for j in [-5.48,5.48]:m.box(x,y+j,h,22,.32,.56,red,'metal')
    for i in range(24):
        a0=i*2*pi/24; a1=(i+1)*2*pi/24
        def point(a,r):return x+cos(a)*r,y+sin(a)*r
        m.strip(point(a0,3.08),point(a1,3.08),h+.06,.126,.24,'7d3b38','metal')
        m.strip(point(a0,3.08),point(a0,5.42/max(abs(cos(a0)),abs(sin(a0)))),h+.08,.083,.2,'84443b','metal')
    for q in [-1,1]:
        for j in range(1,10):m.box(x+q*8.13,y-5.47+j*1.094,h+.05,5.4,.107,.183,dark,'metal')
def makeF():
    for y,Y,X in [(16.2,32.2,51.6),(-32.1,-16.1,48.66)]:
        x=-37.5 if y>0 else -38.4
        a,b,c,d=fronts(x,y,X,Y)
        for s in [a,c]:
            L=s.L
            if s is a and y>0:
                s.span(0,18,4.06,12.18);s.stair(18,24.6);s.span(24.6,32,0,16.24);s.medal(27.6,13.38,'G');s.windows(32,L,13,service=True)
            elif s is c and y<0:
                s.windows(0,L-27,13);s.entry(L-27,L-18.9);s.windows(L-27,L-18.9,2,1,3);s.span(L-18.9,L-.9,4.06,12.18);s.span(L-.9,L,0,16.24)
            else:s.windows(0,L,19,service=True)
            s.cap(0,L)
        for s in [b,d]:s.windows(.09,15.91,3);s.cap(.09,15.91)
        roof(x,y,X,Y)
    for s in [Front((-19.5,-16.1),(-19.5,16.2)),Front((-37.5,16.2),(-37.5,-16.1))]:
        s.windows(0,32.3,7,1,3,cream=True);s.cap(0,32.3)
        s.span(0,32.3,3.58,.48,dark)
    roof(-37.5,-16.4,-19.5,16.5)
    m.box(-28.5,.05,3.69,17.83,32.23,.37,'b5a192','relief')
    for j in range(5):
        y=-15.83+j*7.94
        for x in (-37,-28.5,-20.04):m.box(x,y,-.08,.79,.79,3.77,red,'terra')
        m.box(-28.5,y,3.48,17.8,.74,.21,dark,'terra')
    for i in range(3):
        for j in range(20):
            def pos(t):
                a=-.92+t*1.84/20;r=11.6+i*.49
                return -1.23-cos(a)*r,sin(a)*r+.13
            m.strip(pos(j),pos(j+1),0,.503,.53-.16*i,'bb9f89','sand')
    # End blocks close off the wing interiors without obstructing the cross passage.
    for y in [-16.25,16.35]:m.box(-28.5,y,0,18,.31,4.06,red,'terra')
if __name__=='__main__':
    for k,build in dict(d=makeD,b=makeB,art=makeArt,f=makeF).items():
        if len(sys.argv)>1 and k not in sys.argv:continue
        rng=Random(121818);m=Model('Survey18_'+k,sites[k],k);build()
        correct(m.save(k+'-raw',web=False),C/(k+'.glb'))
