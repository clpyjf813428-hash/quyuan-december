"""The red curtain wall, sunken court, open beams and a continuous route through D."""
import shapely
from masonry import *
DREAL=(-182.,156.,-6.7)
FLOOR=.023;N=14;RISE=.323;TOP=FLOOR+N*RISE;R0=12.04;DROW=(22.92-R0)/N
def polar(r,theta,z):return (r*cos(theta),r*sin(theta),z)
def strip(m,r,R,a,b,z,c,k='rose',g=1,level=None,ao=None):
    h=z if level is None else level
    m.face([polar(r,a,z),polar(R,a,h),polar(R,b,h),polar(r,b,z)],c,k,g,ao=ao)
def riser(m,r,a,b,l,h,col,k='rose',g=1,outward=False):
    if outward:
        m.face([polar(r,b,l),polar(r,b,h),polar(r,a,h),polar(r,a,l)],col,k,g,uv=[(r*b/3.1,-l/3.1),(r*b/3.1,-h/3.1),(r*a/3.1,-h/3.1),(r*a/3.1,-l/3.1)],ao=(.67,1,1,.68))
    else:
        m.face([polar(r,a,l),polar(r,a,h),polar(r,b,h),polar(r,b,l)],col,k,g,uv=[(r*a/3.1,-l/3.1),(r*a/3.1,-h/3.1),(r*b/3.1,-h/3.1),(r*b/3.1,-l/3.1)],ao=(.68,1,1,.67))

def tiers(m):
    tilecols=['d7b4a0','ddbcab','e0bfac','dbb7a6','ceb1a4','e1c0ac','cfa897']
    pal=['b79483','a87e6f','ba9380','b48e7d','c5a192']
    # Diagonal drainage channels at the edge of a low charcoal-coloured semicircular dais.
    for n in range(112):
        a=-pi+pi*n/112;b=a+pi/112
        m.face([(0,0,FLOOR),polar(R0+.025,a,FLOOR),polar(R0+.025,b,FLOOR)],'b9998a','rose',.91)
        m.face([(0,0,FLOOR+.155),polar(7.96,a,FLOOR+.155),polar(7.96,b,FLOOR+.155)],'66717b','darkstage',.92)
        strip(m,7.96,8.035,a,b,FLOOR+.155,'d2baa4','sand')
        strip(m,8.035,8.048,a,b,FLOOR+.155,'c8b6a1','sand',level=FLOOR+.137)
        riser(m,8.049,a,b,FLOOR,FLOOR+.137,'845e50','sand',.84,outward=True)
        strip(m,8.048,8.13,a,b,FLOOR+.005,'65524a','trim')
        for j in (0,1,2,3,4,5):
            strip(m,8.061,8.12,a+(b-a)*j/6,a+(b-a)*(j+.42)/6,FLOOR+.011,'b1957b','detail')
    # Square stone pavers clipped at both radii, with a continuous backing surface at joints.
    field=shapely.Point(0,0).buffer(R0+.013,quad_segs=96).difference(shapely.Point(0,0).buffer(8.116,quad_segs=96))
    for j in range(16):
        for i in range(-16,16):
            q=(i*.79+.003,-(j+1)*.79+.003,(i+1)*.79-.003,-j*.79-.003)
            x=(i+.5)*.79;y=-(j+.5)*.79;d=hypot(x,y)
            if d<7.46 or d>12.7:continue
            poly=shapely.box(*q)
            tint=rng.choice(tilecols);gain=rng.uniform(1.,1.17)*(.8 if j==0 else 1.)
            if 8.69<d<11.45:
                m.face([(q[0],q[1],FLOOR+.012),(q[2],q[1],FLOOR+.012),(q[2],q[3],FLOOR+.012),(q[0],q[3],FLOOR+.012)],tint,'rose',gain)
            else:
                for t in shapely.get_parts(shapely.constrained_delaunay_triangles(field.intersection(poly))):
                    m.face([(xx,yy,FLOOR+.012)for xx,yy in list(t.exterior.coords)[:3]],tint,'rose',gain,hint=(0,0,1))
    for i in range(N):
        r=R0+DROW*i;R=r+DROW;z=FLOOR+RISE*(i+1);n=round(pi*(r+.38)/1.275)
        for j in range(n):
            a=-pi+pi*j/n;b=-pi+pi*(j+1)/n
            margin=.004/r
            c=rng.choice(tilecols);s=rng.uniform(1.025,1.172)
            # Cut stone, darkened vertical joints, eased nose and cap. Contact occlusion belongs to edges.
            riser(m,r,a,b,z-RISE-.009,z-.035,rng.choice(pal),'rose',rng.uniform(.9,1.08))
            riser(m,r-.019,a,b,z-.048,z-.012,'c39b85','rose',s)
            strip(m,r-.019,r+.005,a,b,z-.012,'ead0b8','rose',s,level=z)
            strip(m,r+.005,R+.008,a,b,z-.009,'8c6a5a','rose',.77)
            strip(m,r+.004,R-.007,a+margin,b-margin,z,c,'rose',s,ao=(1.03,.72,.72,1.03))
            strip(m,r+.006,r+.053,a+margin,b-margin,z+.002,'e6cab2','rose',s)
            if (i*3+j)%13==0:
                riser(m,r-.003,a+.006,a+.014,z-RISE,z-.056,'856b5c','rose',.9)
        # Half-risers in the 4 internal aisles and the two narrow stairways along D.
        for j,theta in enumerate([-pi+.029,-pi*.802,-pi*.60,-pi*.4,-pi*.198,-.029]):
            width=1.12 if j in (0,5) else 1.29
            if j in (0,5):theta=-pi+1.56/r if not j else -1.56/r
            length=.414;rr=r-length/2-.008;l=z-RISE
            cx,cy,_=polar(rr,theta,0)
            m.box(cx,cy,l-.025,length+.04,width,RISE*.5+.025,'be9b86','rose',theta)
            m.box(cx,cy,l+RISE*.5-.002,length+.015,width,.009,'d6b6a1','rib',theta)
            for v in [r-.409,r-.385,r-.361]:
                m.box(v*cos(theta),v*sin(theta),l+RISE*.5+.009,.011,width-.025,.004,'826856','trim',theta,1.,'bsnew')
    # Apron and stone expansion joints around the outer perimeter.
    for n in range(96):
        a=-pi+pi*n/96;b=a+pi/96
        strip(m,22.89,28.7,a,b,TOP,'bda799','sand',rng.uniform(.90,1.))
        strip(m,28.7,28.95,a,b,TOP,'ac9284','sand',level=TOP-.102)
        strip(m,23.16,23.31,a,b,TOP+.003,'87796c','sand')
        strip(m,27.92,28.03,a,b,TOP+.003,'91877a','sand')
        strip(m,23.25,28.7,a,a+.00055,TOP+.004,'9b8779','trim')
    # The flat approach sets the datum. The seat ring rises from it.
    # Close the unobserved back of the ring with an estimated retaining apron.
    for j in range(96):
        a=-pi+j*pi/96;b=a+pi/96
        x0=polar(28.945,a,0);x1=polar(28.945,b,0)
        for z,h,c,k in [(-.12,.47,'8a574a','sand'),(.35,TOP-.72,'b35b51','terra'),(TOP-.37,.30,'d0b599','sand')]:
            m.strip(x0,x1,z,.133,h,c,k)
        m.rod(polar(28.66,a,TOP+.95),polar(28.66,b,TOP+.95),.038,'968d7c','handrail')
        m.rod(polar(28.66,a,TOP+.34),polar(28.66,b,TOP+.34),.023,'968d7c','handrail')
        m.rod(polar(28.66,a,TOP),polar(28.66,a,TOP+.95),.024,'968d7c','handrail')
        if j%4==0:
            u,v,_=x0;m.box(u,v,.04,.25,.36,TOP-.28,'9d4b41','terra',a)
    for sign in [-1,1]:
        m.box(sign*26,.047,-.15,6.01,.26,TOP+.146,'b35950','terra')
        m.box(sign*26,.05,TOP-.126,6.08,.326,.162,'dcc3ae','sand')
    # End handrails, with posts bolted into stone. No obstacle crosses the centre of an aisle.
    for sign in (-1,1):
        t=lambda x:(sign*x,-.92,FLOOR+RISE*(x-R0+.54)/DROW)
        for up,rad in [(.98,.036),(.42,.018),(.85,.017)]:
            m.rod(plus(t(R0-.63),(0,0,up)),plus(t(22.99),(0,0,up)),rad,'d2d1c8','handrail',10,caps=True)
        for j in range(15):
            x=R0-.05+j*(22.82-R0)/14;p=t(x)
            m.rod((p[0],p[1],FLOOR+RISE*j-.01),plus(p,(0,0,.985)),.025,'acafaf','handrail',8)
            m.box(p[0],p[1],FLOOR+RISE*j,.12,.115,.031,'929591','trim')

def pergola(m):
    # Two rings of square auburn pillars, rectilinear infill beams, open sky above.
    for n in range(18):
        a=-pi+pi*(n+.5)/18
        if n not in (3,7,10,14):
            lo=a-pi/36+.001;hi=a+pi/36-.001
            for f,z,rad in [(1,.998,.039),(1,.128,.019),(1,.876,.017)]:
                m.rod(polar(23.27,lo,z+TOP),polar(23.27,hi,z+TOP),rad,'c4c6c4','handrail',7)
            for p in range(5):
                t=lo+(hi-lo)*p/4
                m.rod(polar(23.27,t,TOP),polar(23.27,t,TOP+1.),.022 if p%2 else .033,'989c96','handrail',6)
            for p in range(16):
                t=lo+(hi-lo)*(p+.5)/16
                m.rod(polar(23.27,t,TOP+.115),polar(23.27,t,TOP+.89),.0112,'8e928e','handrail',4)
    n=16
    for j in range(n+1):
        t=-pi+pi*j/n
        for r,z in [(23.94,TOP+3.735),(27.68,TOP+4.345)]:
            u,v,h=polar(r,t,0)
            m.box(u,v,TOP,.53,.57,z-TOP+.16,'bb7659','terra',t)
            m.box(u,v,TOP,.565,.617,.153,'70564d','sand',t)
            m.box(u,v,z-.105,.584,.602,.14,'915843','wall',t)
            if j:
                left=polar(r,t-pi/n,.1)
                m.strip(left,(u,v),z-.358,.48,.48,'e8e1d4','relief',.99,'we')
                m.strip(left,(u,v),z+.115,.515,.062,'f4e8dc','trim',1.,'we')
                m.strip(left,(u,v),z-.337,.505,.028,'c2b7aa','trim',1.,'we')
        m.strip(polar(23.42,t,.1),polar(28.13,t,.1),TOP+3.70,.438,.463,'e0d9ce','relief')
        if j:
            t0=t-pi/n/2.
            m.strip(polar(23.7,t0,.1),polar(27.92,t0,.1),TOP+3.755,.301,.31,'f2ece5','relief')
            x,y,_=polar(25.5,t0,0)
            m.box(x,y,TOP+3.668,.93,.31,.083,'777f7f','metal',t0)
            m.box(x,y,TOP+3.661,.83,.25,.017,'dad7c9','light',t0)

def walk_under(m):
    # Through opening in the retaining wall, plinth, paving and D. Single-level covered passage confirmed on video 140133.
    b=m.box;lo=8.06;hi=12.89;start=2.48;Z=FLOOR-.002
    for x0,x1 in [(-24.1,5.29),(13.08,24.1)]:
        b((x0+x1)/2,-.15,FLOOR-.14,x1-x0,.68,4.095,'c76a56','terra')
        b((x0+x1)/2,-.504,FLOOR+.006,x1-x0,.075,.126,'8d4f47','terra')
        for j in range(round((x1-x0)/3.2)):
            x=x0+3.2*j+.12
            b(x,-.501,FLOOR+.057,.013,.016,3.22,'955045','trim',skip='nebtw')
        for j in range(round((x1-x0)*1.24)):
            x=rng.uniform(x0+.08,x1-.08);l=rng.uniform(.055,.51);w=rng.uniform(.008,.044)
            if abs(x)<7 or abs(x)>13:
                b(x,-.508,FLOOR+3.05-l-rng.random()*.37,w,.009,l,'d2a184','detail',g=rng.uniform(.66,1.),skip='tbenw')
    b(9.16,-.133,FLOOR+2.84,8.09,.75,1.005,'ac574d','terra')
    b(9.15,-.231,FLOOR+2.713,7.91,.659,.145,'b5a69c','sand')
    b(7.864,.63,FLOOR-.079,.524,2.35,2.84,'a69b93','sand')
    b(12.951,.582,FLOOR-.077,.267,2.32,2.83,'968679','sand')
    b(5.327,.4,FLOOR-.07,.154,1.68,2.85,'80554b','terra')
    b(6.43,1.01,FLOOR-.065,2.42,.129,2.81,'695757','inside')
    b(6.43,.27,FLOOR-.14,2.49,1.66,.16,'8e7568','sand')
    b(6.44,.35,FLOOR+2.68,2.53,1.64,.206,'796b63','wall')
    for x in (5.91,6.99):
        b(x,.507,Z+.095,.947,.445,.666,'b3ab9d','frame')
        b(x,.512,Z+.001,.811,.37,.10,'504940','metal')
        m.rod((x-.03,.291,Z+.422),(x-.03,.256,Z+.422),.264,'565853','metal',24,caps=True)
        for t in range(21):
            z=(t-10)*.0225
            b(x-.03,.246,Z+.422+z,2*sqrt(.25**2-z*z),.022,.009,'949388','detail',skip='tbenw')
        m.rod((x-.03,.257,Z+.422),(x-.03,.234,Z+.422),.076,'838275','metal',12,caps=True)
    level(m,lo,hi,Z)
def facade(m):
    b=m.box
    frame='eee9da';metal='b0ae9e';rframe='b25951'
    width=7.25;floors=4;sr=3.76;pitch=4.069;top=sr+pitch*floors;total=7*width
    # Continuous back wall and the mullion returns remain structurally separate.
    b(0,-.041,-.82,total,.96,.194,'b25b50','terra')
    b(0,-.092,top-.106,total+.15,1.76,.42,'a45048','terra')
    b(0,-.04,top+.28,total+.39,1.92,.117,'d2b6a1','sand')
    b(0,+.04,top+.38,total+.151,.37,.46,'a1544b','terra')
    for i in range(8):
        x=(i-3.5)*width
        b(x,-.102,sr-.14,.456,1.37,top-sr+.3,rframe,'terra')
        for side in (-1,1):
            b(x+side*.222,-.788,sr,.055,.064,top-sr,frame,'frame',skip='tbn')
    for side in (-1,1):b(side*total/2,.103,sr,.56,2.13,top-sr,rframe,'terra')
    # Each of seven broad bays has seven lights. Real intermediate slabs, opening sashes,
    # railing and ceiling strips sit behind a second layer of lightly reflective glazing.
    for k in range(floors):
        floor=sr+k*pitch
        b(0,.025,floor-.024,total,1.234,.18,'bcb6a3','sand',skip='new')
        for bay in range(7):
            x=(bay-3)*width
            gap=width-.474;l=x-gap*.5;d=gap/7.
            z=floor;gid=(bay+k)%5
            b(x,.234,floor+.016,gap,.05,pitch-.022,'777d7b','inside',g=.72,skip='tbenw')
            # Depth strip, rail and reflected dark apertures in the corridor.
            b(x,-.065,z+.087,gap,.64,.07,'756e63','inside',skip='benw')
            for j in range(3):
                dr=x+(-1+j)*1.85
                if rng.random()<.63:
                    b(dr,.101,z+.098,1.08,.082,2.312,'4a4d4c','inside',skip='tbenw')
                    b(dr,.053,z+.926,.834,.032,1.25,rng.choice(['8e9b9b','a8b6b3','9daaad','454f50']),'glass',skip='tbenw')
            b(x,.06,z+2.755,gap,.24,.444,'9e9c91','inside',skip='tenw')
            for j in range(2):
                if rng.random()<.68:
                    b(x-1.815+j*3.39,-.087,z+2.697,1.19,.238,.045,'dce3d6','light',skip='tewn')
                    if j%2:b(x-1.53+j*3.39,-.323,z+2.552,.73,.066,.026,'c9d5cf','light',skip='tewn')
            for a in (1.005,.815,.124):
                b(x,-.363,z+a,gap,.048,.047 if a>=1 else .023,'b0ac9d','frame',skip='newb')
            for j in range(20):
                b(l+d*(j+.5)*7/20.,-.353,z+.121,.019,.037,.872,'a2998c','frame',skip='netbw')
            b(x,-.079,z+3.083,gap,.79,.835,'e5e1d5','wall',skip='ntwe')
            b(x,-.312,z+3.001,gap,.243,.086,'b8b7a8','frame',skip='ntwe')
            b(x,-.372,z+3.753,gap,.18,.075,'bcbab0','frame',skip='ntwe')
            for i in range(7):
                xc=l+d*(i+.5)
                # Glazed outer skin. The opaque depth behind it is physical and safe for small GPUs.
                clear=rng.random()>.21
                col=rng.choice(['c9d9df','c3d1d6','aabfc6','b6cbd6','adc0bf'])if clear else '9da8a7'
                m.face([(xc-d*.496,-.694,z+.04),(xc+d*.496,-.694,z+.04),(xc+d*.496,-.694,z+pitch-.039),(xc-d*.496,-.694,z+pitch-.039)],col,'window',rng.uniform(.82,1.03))
                if i in (1,2,4,5):
                    bottom=z+.993;hh=.876;tilt=.135 if rng.random()<.28 else .021
                    for up in (0,1):
                        b(xc,-.734-tilt*(1-up),bottom+up*(hh-.047),d-.012,.071,.061,frame,'frame',skip='new')
                    for side in (-1,1):
                        xx=xc+side*(d*.5-.041)
                        m.face([(xx-.031,-.76-tilt,bottom),(xx+.031,-.76-tilt,bottom),(xx+.031,-.759,bottom+hh),(xx-.031,-.759,bottom+hh)],frame,'frame')
                    if tilt>.08:
                        m.face([(xc-d*.46,-.755-tilt,bottom+.051),(xc+d*.46,-.755-tilt,bottom+.051),(xc+d*.46,-.751,bottom+hh-.042),(xc-d*.46,-.751,bottom+hh-.042)],'c4cfcf','window')
                if i!=0:
                    b(l+i*d,-.721,z+.004,.052,.099,pitch-.005,frame,'frame',skip='nbt')
            for height,depth in [(0.,.061),(.967,.062),(3.026,.078),(pitch-.083,.084)]:
                b(x,-.724,z+height,gap,.10,depth,frame,'frame',skip='new')
    # A shallow sill at the weathered line between curtain wall and the sunken level.
    b(0,-.656,sr-.089,total+.72,.341,.107,'ce987f','terra')
    # Side kneewalls form the cap of the buried retaining wall.
    for sign in (-1,1):
        b(24.036*sign,-.01,TOP-.620,3.336,.52,.63,'b26454','terra')
        b(24.036*sign,-.01,TOP-.01,3.312,.61,.077,'debaa4','sand')
def assemble():
    m=Model('阳光会场 · D 楼南侧 / Sun Court',DREAL,'sun')
    tiers(m);pergola(m);walk_under(m);facade(m)
    from tangents import correct
    correct(m.save('court-raw',web=False),C/'sun-court.glb')
def level(m,lo,hi,Z):
    # 03:19-03:31 continuous red floor. Reference heights to the bottom of the seating bowl.
    # Start flush at y=0 so the corridor slab does not Z-fight with the y<=0 sun-court pavers at z=0.035.
    b=m.box;x=(lo+hi)/2;w=hi-lo
    b(x,8.957,Z-.136,w+.07,17.914,.15,'aa7262','rose')
    for i in range(17):
        b(x,.62+i*1.03,Z+.014,w,.015,.003,'905e51','trim')
    for sign in (-1,1):
        q=x+sign*(w*.5+.10)
        b(q,9.12,Z-.095,.217,18.30,4.06,'e4d9c6','terra')
        b(q-sign*.132,9.16,Z+.02,.066,18.01,.243,'803f35','rose')
        for j in [3.71,8.37,13.13]:
            b(q-sign*.146,j,Z+.97,.106,3.83,1.72,'706962','metal')
            b(q-sign*.208,j,Z+1.034,.034,3.68,1.6,'bcc8c8','glass')
            for l in (-1,0,1):
                b(q-sign*.233,j+l*1.2,Z+1.16,.018,1.071,1.34,'dfd8cc','detail')
                b(q-sign*.25,j+l*1.2,Z+2.28,.02,1.075,.18,'56768b','frame')
                for a in range(6):b(q-sign*.25,j+l*1.2,Z+1.35+a*.126,.025,.821,.021,'a89f90','detail')
        for j in (1.75,6.1,10.75,15.48,17.83):
            b(q-sign*.158,j,Z,.224,.32,3.92,'d0bfa9','sand')
    b(x,9.16,Z+3.93,w+.22,18.15,.454,'e1dace','relief')
    for j in range(7):
        y=1.24+j*2.69
        b(x,y,Z+3.566,w,.193,.37,'d3cbbd','relief')
        if j<6:
            for dx in (-1.54,0,1.54):b(x+dx,y+1.345,Z+3.81,.12,2.69,.12,'cfc7ba','relief')
            for dx in (-.916,.916):
                b(x+dx,y+1.345,Z+3.836,.349,.377,.083,'aea89c','metal')
                b(x+dx,y+1.345,Z+3.82,.276,.309,.022,'fff8e1','light')
            for a in (-1,1):
                m.rod((x+a*2.22,y,Z+3.57),(x+a*.1,y+1.27,Z+3.9),.065,'e0d9cb','frame')
                m.rod((x+a*2.22,y+2.69,Z+3.57),(x+a*.1,y+1.27,Z+3.9),.065,'e0d9cb','frame')
    # The same level runs from the paved north approach to the ring.
    b(x,17.86,Z+3.45,w+.72,.57,.60,'b6584d','terra')
    b(x,18.31,Z+3.32,w+1.07,1.63,.196,'d9c7b6','sand')
    for i in (lo-.115,hi+.115):b(i,18.03,Z-.03,.298,.492,3.373,'c7b49e','sand')
    def height(u,v):
        return Z+.014
    xs=[x-20+j for j in range(41)]
    ys=[17.914,19.06,20.2]+[20.2+j*1.23 for j in range(1,21)]
    # Close the narrow joint, no change in grade.
    b(x,17.914,Z-.116,w,.014,.129,'bf9e8c','rose')
    for j,(v,V) in enumerate(zip(ys,ys[1:])):
        for i,(u,U) in enumerate(zip(xs,xs[1:])):
            a,b1,c,d=[(xx,yy,height(xx,yy))for xx,yy in ((u,v),(U,v),(U,V),(u,V))]
            green=(i<12 or i>=28) and j>=12
            col='829050' if green else ('b19a83' if i in (14,25) else ('c9b8a4' if (i+j)%3 else 'c3b59e'))
            for tri in ((a,b1,c),(c,d,a)):m.face(tri,col,'sand')
if __name__=='__main__':assemble()
