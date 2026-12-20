"""Original SafeNet animation. Python 3 + Pillow, NumPy and imageio-ffmpeg."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np
from pathlib import Path
from math import sin,cos,pi,exp
import os, random, subprocess, sys, tempfile, wave, functools, concurrent.futures
import imageio_ffmpeg
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'films'
OUT.mkdir(exist_ok=True)
W,H=1280,720
FPS=20
ink='#17232a'
deep='#101e23'
red='#ce4824'
gold='#f4bf66'
paper='#ffebc1'
# Three times of day: last sun, midnight storm, sunrise.
palettes=[
 ['#426b73','#f3ac68','#ffe497','#c7865b','#946357','#61464a','#3e393e','#222931','#111e26'],
 ['#102235','#436876','#80a8a2','#526b75','#425868','#344958','#263746','#1b2b35','#0c1921'],
 ['#68878b','#efbc93','#fff1b1','#c78e76','#9e685c','#705158','#45404a','#31353e','#1c252c']]
labels=['17 FM','5000','0 0 0 0 0 0','CHAT','PHOTO','LIVE','MIC','ID','LOG OUT','?','17',
'OFF AIR','PIN','EXE','2FA','18:00','EDIT','AUDIO','LOGIN','POSTER','LIVE','0 : 0',
'17 FM','QR','LOGIN','BACKUP','POLL','SOS','2FA','FILE','LIVE','18:00','ON AIR']
@functools.lru_cache(None)
def font(n,b=False):
    for path in (('C:/Windows/Fonts/arialbd.ttf' if b else 'C:/Windows/Fonts/consolab.ttf'),'/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'):
        if Path(path).exists():return ImageFont.truetype(path,n)
    return ImageFont.load_default(size=n)
def circ(d,x,y,r,c,outline=None,w=1):
    d.ellipse((x-r,y-r,x+r,y+r),fill=c,outline=outline,width=w)
def label(d,xy,s,n,c=paper,b=False):
    d.text(xy,s,fill=c,font=font(n,b),anchor='mm')
def rr(d,coords,r,c,b=None,w=1):
    d.rounded_rectangle(coords,r,c,b,w)
def layer(size=(1600,820)):
    im=Image.new('RGBA',size)
    return im,ImageDraw.Draw(im)
def stamp(im,s,x,y):
    im.paste(s,(round(x),round(y)),s)
def gradient(top,bottom,size):
    return Image.composite(Image.new('RGB',size,bottom),Image.new('RGB',size,top),Image.linear_gradient('L').resize(size))
def pine(d,x,y,k,c):
    d.line((x,y,x,y-k),c,max(2,k//26))
    for j in range(6):
        w=k*(.047+j*.018)
        h=y-k+j*k*.115
        d.polygon([(x,h),(x+w,h+.27*k),(x,h+.225*k),(x-w,h+.27*k)],c)
def tower(d,x,y,h,c):
    def p(i,j):return (x+i*h/300,y+j*h/300-h)
    def line(a,b,w=2):d.line([p(*a),p(*b)],c,max(1,int(w*h/300)))
    for s in (-1,1):
        for j in range(6):
            w=8+j*4
            line((w*s,90+j*35),(s*(w+4),125+j*35),4)
            line((w*s,90+j*35),(-s*(w+4),125+j*35))
            line((w*s,90+j*35),(-s*w,90+j*35))
        line((0,0),(s*8,90),3)
        line((0,75),(s*134,300),1)
        for j in range(3):line((0,24+j*11),(s*(11+j*5),24+j*11),3)
    for yy in (86,143,224):
        d.rectangle((*p(-28,yy),*p(28,yy+6)),c)
        for a in range(-27,28,8):line((a,yy),(a,yy-9))
        line((-28,yy-9),(28,yy-9))
    d.pieslice((*p(8,94),*p(48,134)),35,218,c)
    line((28,130),(28,143),5)
    circ(d,*p(0,0),4,red)
def house(d,x,y,w,h,c,lit,rng):
    d.rectangle((x,y,x+w,y+h),c)
    d.rectangle((x+w*.74,y,x+w,y+h),ink)
    d.rectangle((x-3,y,x+w+3,y+3),ink)
    if rng.random()<.48:
        d.rectangle((x+w*.38,y-10,x+w*.75,y),c)
        d.line((x+w*.57,y-30,x+w*.57,y),c,2)
        d.line((x+w*.43,y-26,x+w*.71,y-26),c,1)
    for i in range(6,w-5,10):
        for j in range(10,h-6,13):
            if rng.random()<.42:d.rectangle((x+i,y+j,x+i+4,y+j+6),lit if rng.random()<.46 else '#536365')
def city(e,seed,kind):
    R=random.Random(137+seed)
    C=palettes[e]
    sky=gradient(C[0],C[1],(1600,465))
    bg=Image.new('RGB',(1600,820),C[1]);bg.paste(sky)
    d=ImageDraw.Draw(bg)
    sun=R.choice([510,960,1030]) if kind!='hero' else 970
    sy=R.randint(166,293)
    for r in range(180,79,-10):
        d2=ImageDraw.Draw(bg,'RGBA');circ(d2,sun,sy,r,(255,213,132,9))
    circ(d,sun,sy,78 if e!=1 else 48,C[2])
    if e==1:
        for i in range(200):circ(d,R.randrange(1600),R.randrange(300),R.random()*1.25,paper)
    for j in range(27):
        x=R.randrange(1600);y=R.randrange(60,370);w=R.randint(60,340)
        d2.polygon([(x-w,y),(x+w,y-2),(x+w*.25,y-6),(x,y-12)],(255,235,191,40))
    for j in range(4):
        pts=[];k=R.random()*5
        for x in range(0,1610,8):
            y=337+j*62+55*sin(x/140+k)+21*cos(x/56+2*k)+6*sin(x/14)+R.randint(-3,4)
            pts.append((x,y))
        d.polygon(pts+[(1600,820),(0,820)],C[3+j])
        if j==3:
            for x,y in pts:pine(d,x,y+5,R.randrange(9,30),C[6])
    mid,m=layer()
    for x in range(0,1600,48):
        h=R.randint(36,170)
        house(m,x,650-h,R.randint(42,72),h,C[6],gold,R)
    m.rectangle((0,639,1600,820),C[6])
    tx=1020 if kind in ('hero','broadcast','roof') else R.choice([430,895,1120])
    m.polygon([(20,760),(tx-340,520),(tx-140,422),(tx+80,413),(tx+325,536),(1599,580),(1600,820),(0,820)],C[7])
    for i in range(110):
        x=R.randrange(-250,250)
        pine(m,tx+x,447+int(abs(x)*.27),R.randrange(35,91),C[7])
    tower(m,tx,423,324,C[7])
    house(m,tx-110,387,86,40,C[7],gold,R)
    m.polygon([(tx-120,388),(tx-81,370),(tx-27,370),(tx-11,388)],C[7])
    front,f=layer()
    for x in range(-15,1650,65):
        h=R.randint(90,254)
        house(f,x,820-h,R.randrange(65,118),h,C[8],gold,R)
    for x in range(0,1600,18):
        if x<315 or x>1335:pine(f,x,810,R.randint(150,520),C[8])
    if kind=='tram':
        for y in (515,520,600,632):f.line((0,y,1600,y),deep,5)
        for x in range(0,1600,140):
            f.line((x,515,x+140,632,x+140,515,x,632,x,515),deep,9)
            f.line((x,632,x,820),deep,15)
            f.line((x,515,x,240),deep,5)
        f.line((0,278,1600,278),deep,3)
    if kind in ('roof','hero'):
        f.rectangle((0,625,1600,820),deep)
        f.line((0,532,1600,532),deep,10)
        for x in range(0,1600,118):f.line((x,532,x,650),deep,7)
    car,c=layer((940,270))
    for x in (4,469):
        c.polygon([(x+170,55),(x+221,1),(x+303,1),(x+247,55)],None,ink,5)
        rr(c,(x,48,x+458,224),26,ink)
        rr(c,(x+4,56,x+454,194),20,'#b5482a',deep,4)
        c.rectangle((x+6,91,x+452,165),paper)
        for j in range(9):
            a=x+14+j*49
            rr(c,(a,98,a+39,151),5,'#f5bb60',deep,4)
            if R.random()<.72:
                circ(c,a+21,124,9,ink)
                c.ellipse((a+7,134,a+31,150),ink)
            c.line((a+6,144,a+32,103),'#ffdf9650',4)
        for j in (65,89,355,380):circ(c,x+j,218,18,deep,ink,3)
        label(c,(x+224,179),'17  /  CITY LINE',13)
        c.rectangle((x+4,190,x+450,195),gold)
        circ(c,x+452,174,6,paper)
    def frame(t):
        im=bg.crop((135+round(22*t),40,1415+round(22*t),760))
        stamp(im,mid,-122-63*t,-35)
        a=tx-122-63*t
        q=ImageDraw.Draw(im,'RGBA')
        if sin(t*23)>.05:
            circ(q,a,64,15,(255,61,24,46));circ(q,a,64,5,'#ffb35a')
        if kind in ('broadcast','hero'):
            for j in range(3):
                u=(t*2+j/3)%1;r=40+u*268
                for direction in (145,-35):q.arc((a-r,70-r,a+r,70+r),direction,direction+70,(255,245,199,int(175*(1-u))),3)
        for i in range(9):
            x=70+i*26+t*435;y=189+25*sin(i*.68+t*5)-t*94
            f=sin(33*t+i)*6
            q.line((x-8,y-f,x,y,x+8,y-f),C[7],2)
        stamp(im,front,-70-t*194,-35)
        if kind=='tram':stamp(im,car,-892+t*2160,243)
        if kind in ('hero','roof'):
            # Reporter in a windbreaker and a loose red scarf, seen from behind.
            x=round(326-110*t); y=477
            q.polygon([(x-65,667),(x-25,y+27),(x+37,y+30),(x+68,668)],deep)
            q.polygon([(x-81,657),(x-65,487),(x-24,426),(x+14,409),(x+58,454),(x+79,592),(x+65,651)],'#18282d')
            q.polygon([(x+8,430),(x+46,442),(x+55,465),(x+16,457),(x-52,520)],'#395358')
            q.ellipse((x-37,358,x+36,443),deep)
            q.polygon([(x-35,398),(x-20,359),(x+13,345),(x+42,362),(x+51,385),(x+28,386),(x+18,419)],deep)
            q.arc((x-33,351,x+34,434),172,357,'#da9a53',5)
            circ(q,x+9,403,17,'#815439',ink,5);circ(q,x+9,403,6,gold)
            q.polygon([(x-53,429),(x+31,420),(x+50,450),(x-57,463)],red)
            strip=[(x-22-i*6,435+sin(i*.28-18*t)*(i*.43)+i*.56) for i in range(54)]
            q.polygon(strip+[(a,b+21-i*.26) for i,(a,b) in reversed(list(enumerate(strip)))],red)
            q.line(strip,'#fa934d',3)
            rr(q,(x-62,498,x+16,625),22,'#1c3033','#101f24',6)
            rr(q,(x-51,525,x+4,582),9,'#354644')
            label(q,(x-24,555),'17',24,paper,True)
        if kind=='broadcast' and seed==32:
            for j,(x,y) in enumerate([(297,180),(619,310),(1100,201),(746,100),(417,350)]):
                v=(2*t+.2*j)%1
                for n in range(32):
                    a=n*pi/16
                    r=(v**.5)*117*(1-.35*(n%2))
                    circ(q,x+cos(a)*r,y+sin(a)*r+v*v*70,3*(1-v),(255,201 if n%2 else 126,89,int(255*(1-v))))
        return im
    return frame

def desk(e,id,kind):
    R=random.Random(137+id)
    bg=gradient('#304849','#0f2027',(1540,850));d=ImageDraw.Draw(bg)
    for j in range(520):
        x=R.randrange(1540);y=R.randrange(850)
        d.line((x,y,x+R.randrange(18,172),y),'#263a3c',1)
    for x in range(0,1600,200):
        d.line((x,0,x,850),'#15292d',4)
        for y in (70,760):circ(d,x+14,y,6,deep,'#496061',2)
    if kind=='radio':
        rr(d,(172,96,1355,736),48,deep)
        rr(d,(166,72,1349,710),40,'#b06138',deep,8)
        rr(d,(190,91,1326,690),32,'#d7b384','#744029',6)
        for x in (216,1290):
            for y in (118,659):
                circ(d,x,y,9,'#806044',deep,2);d.line((x-5,y+5,x+5,y-5),ink,3)
        for x in range(243,399,11):
            for y in range(147,555,12):circ(d,x,y,4,'#42352d')
        rr(d,(435,132,1266,562),21,ink,'#a1825e',8)
        rr(d,(478,190,1224,507),11,'#172523','#594531',6)
        for x in (675,1029):
            circ(d,x,353,144,deep,'#79704f',4)
        rr(d,(240,585,404,636),7,ink)
        label(d,(322,609),'RADIO  17',23)
        for i in range(8):
            x=480+i*68
            rr(d,(x,592,x+57,651),5,deep)
            rr(d,(x,582,x+57,638),5,red if i==0 else paper,ink,3)
            d.line((x+4,626,x+52,626),'#947550',4)
        for x in (1112,1220):
            circ(d,x,616,43,'#554942',ink,5);circ(d,x,610,33,ink,'#988467',2)
        label(d,(850,165),'S T E R E O   /   R E C O R D E R    •    %02d'%id,18)
    elif kind=='signal':
        rr(d,(220,70,1298,750),47,ink,'#84573c',14)
        rr(d,(283,122,1076,649),62,'#142d30','#486053',9)
        for x in range(339,1040,54):d.line((x,161,x,621),'#2d4d47')
        for y in range(175,629,46):d.line((306,y,1055,y),'#2d4d47')
        for y in (201,356,507):
            circ(d,1180,y,57,deep,'#896849',6);circ(d,1180,y,44,'#33474a')
            for n in range(17):
                a=n*pi/10
                d.line((1180+cos(a)*64,y+sin(a)*64,1180+cos(a)*70,y+sin(a)*70),paper,2)
        label(d,(690,700),'17   /   S I G N A L    M O N I T O R',21)
        label(d,(481,206),'CH. 17    |    REC %02d'%id,22,'#95c9a1')
    elif kind=='phone':
        for j in range(3):
            photo,g=layer((396,443))
            g.rectangle((0,0,395,441),paper)
            g.rectangle((17,17,378,358),palettes[e][1])
            for i in range(12):
                h=R.randrange(40,158)
                g.rectangle((17+i*30,358-h,47+i*30,358),palettes[e][5])
            tower(g,186,306,254,ink)
            label(g,(191,398),'FM  17     •     0%d'%(j+1),23,ink)
            stamp(bg,photo.rotate(14-12*j,expand=True,resample=2),108+j*66,94+j*61)
        for r in (124,115,91,70,42,38):
            circ(d,1355,540,r,deep if r==124 else None,'#476164',5)
        d.line((1352,541,1375,436),gold,10)
        rr(d,(674,42,1081,790),52,deep,'#a78765',6)
        rr(d,(699,72,1056,761),38,'#f3ddae')
        rr(d,(798,69,950,94),10,deep)
        d.line((717,201,1037,201),ink,3)
        label(d,(878,156),'R A D I O   1 7',26,ink)
        rr(d,(810,726,947,734),4,deep)
    else:
        rr(d,(150,42,1370,784),15,'#c7ad7d',deep,6)
        for i in range(80):
            x=R.uniform(185,1320);y=R.uniform(85,680)
            d.rectangle((x,y,x+R.randrange(13,52),y+R.randrange(11,63)),'#b09a72')
        for x in range(182,1368,42):d.line((x,57,x,756),'#b59e74')
        for y in range(82,750,42):d.line((171,y,1349,y),'#b59e74')
        d.line([(x,410+79*sin(x*.008)+42*cos(x*.021)) for x in range(163,1365)],'#5a8580',37)
        for i in range(5):
            pine(d,1090+38*i,274-16*(i%2),118,ink)
        tower(d,1100,301,189,ink)
        for x,y,s in ((406,251,'CLUB'),(658,568,'LINE  17'),(1049,364,'FM  17')):
            rr(d,(x-77,y-57,x+77,y-20),4,ink);label(d,(x,y-38),s,20)
        label(d,(430,128),'S E C T O R    %02d'%id,28,ink)
        d.rectangle((865,574,1257,698),outline=ink,width=3)
        label(d,(1061,633),labels[id],37,'#933d26')
        for x in (188,1339):
            for y in (80,741):circ(d,x,y,11,red,ink,3)
    def frame(t):
        im=bg.copy()
        q=ImageDraw.Draw(im,'RGBA')
        if kind=='radio':
            for n,x in enumerate((675,1029)):
                circ(q,x,353,119+(-1)**n*int(12-24*t),'#3f2d29')
                circ(q,x,353,129,(194,216,197,58),'#c6ba98',4)
                for j in range(5):
                    a=t*10+2*pi*j/5
                    circ(q,x+78*cos(a),353+78*sin(a),33,'#2b2c26','#9a8b6a',4)
                    circ(q,x+108*cos(a+.44),353+108*sin(a+.44),5,paper)
                circ(q,x,353,36,'#aa6039',deep,4)
                circ(q,x,353,16,ink)
            circ(q,1200,162,9,red if sin(t*30)>0 else '#692821')
            q.line((1112,610,1112+24*cos(2*t-2),610+24*sin(2*t-2)),paper,5)
        if kind=='signal':
            for x in range(328,1037,3):
                y=382+int(sin(.036*x+t*31)*sin(.009*x-t*7)*88+12*sin(.1*x+t*12)+18*sin(x*.4+t*40))
                q.line((x,382,x,y),'#eaaa63' if e==1 else '#99c9a0',2)
            x=330+int((t*2%1)*697)
            q.line((x,165,x,590),paper,3)
            for i in range(25):q.line((x-i,165,x-i,590),(255,237,157,86-i*3))
            label(q,(690,553),labels[id][:int(1+t*28)],40,gold)
            for y in (201,356,507):
                a=y+sin(t*3)*1.3;q.line((1180,y,1180+cos(a)*40,y+sin(a)*40),paper,6)
        if kind=='phone':
            for i in range(3):
                v=min(1,max(0,t*4-i*1.1))
                if not v:continue
                x=727+round((1-v)**2*180)+i%2*47;y=247+143*i
                rr(q,(x,y,x+252,y+103),20,ink if i!=1 else '#aa442a')
                if i==0:label(q,(x+126,y+52),labels[id],29 if len(labels[id])<10 else 23)
                if i==1:
                    for j in range(23):
                        h=5+23*abs(sin(t*12+j)*sin(j*.32))
                        q.line((x+19+10*j,y+52-h,x+19+10*j,y+52+h),paper,4)
                if i==2:
                    for j in range(3):circ(q,x+86+j*40,y+52+7*sin(t*24+j),8,gold)
        if kind=='map':
            points=[(406,251),(471,346),(565,357),(658,568),(837,474),(935,489),(1049,364)]
            for i,(x,y) in enumerate(points):
                if i>t*7:break
                if i<6:
                    x2,y2=points[i+1];v=min(1,t*7-i)
                    q.line((x,y,x+v*(x2-x),y+v*(y2-y)),'#9b3525',6)
                circ(q,x,y,11,red,ink,3)
                circ(q,x,y,int(17+13*sin(t*16+i)),None,'#9f512f',2)
        x=round(84+90*t);y=round(40+32*t)
        return im.crop((x,y,x+W,y+H))
    return frame

# Light table, overhead tracking shot. Marks are drawn in the order the crew finds them.
def evidence(e,id,kind):
    R=random.Random(610+id)
    bg=gradient('#574334','#1f2829',(1550,880))
    d=ImageDraw.Draw(bg)
    for x in range(0,1550,130):
        d.line((x,0,x,880),deep,4)
        for i in range(80):
            y=R.randrange(875);a=x+R.randrange(125)
            d.line((a,y,a,y+R.randrange(60,300)),R.choice(['#392f29','#4b3b32','#343532']))
    # Contact sheets, inky registration marks and hinged brass clips.
    for j in range(4):
        s,g=layer((1090,586))
        rr(g,(0,0,1089,585),16,['#726759','#90452e','#b28556','#ebd4ad'][j],deep,4)
        if j==3:
            for y in range(52,535,32):g.line((60,y,1018,y),'#cfbb9c')
            for i in range(4):
                x=55+(i%2)*977;y=48+(i//2)*491
                circ(g,x,y,14,ink,'#c58448',3)
            for x in range(100,1000,9):
                g.line((x,540,x,540+(18 if x%5==0 else 8)),ink)
            label(g,(831,96),'R A D I O   •   1 7',25,ink,True)
            label(g,(834,140),'B %02d   /   %02d'%(e+1,id),23,'#8e4a32')
            for n in range(5):
                x=739+44*n
                rr(g,(x,186,x+30,198),3,red if n<=(id%11)//2 else '#b69b74')
        stamp(bg,s.rotate([7,-6,2,0][j],expand=True,resample=2),210 if j!=3 else 235,100 if j!=3 else 150)
    for i in range(3):
        x=175+i*34;y=319
        rr(d,(x,y,x+18,y+192),8,['#97432b','#be7538','#172d31'][i],ink,2)
        d.polygon([(x,y),(x+18,y),(x+9,y-38)],paper)
        d.polygon([(x+5,y-21),(x+13,y-21),(x+9,y-38)],ink)
    rr(d,(666,118,858,193),9,ink)
    rr(d,(691,85,833,172),14,None,'#ad8862',10)
    d.line((704,144,818,144),'#e1ba7f',5)
    cx,cy=598,443
    # A strip of field notes beside each object.
    tag=['FM17','5000','••••••','NIKI','PHOTO','LIVE','MIC','ID','LOG OUT','POLL','17',
        '22:40','NIKI ?','EXE','2FA','18:00','16:17','VOICE','SIGN IN','POSTER','LIVE','3 : 2',
        '06:10','QR','LOGIN','BACKUP','POLL','SOS','2FA','FILE','LIVE','18:00','ON AIR'][id]
    label(d,(1063,446),tag,42,ink,True)
    for i in range(55):
        x=942+i*4
        d.line((x,539,x,539+R.randint(28,59)),ink,1+i%3)
    if id in (6,9,18,23,26):
        # The owl logo. The forged sticker peels away from the original in part three.
        circ(d,cx,cy,177,ink,'#af643c',8)
        d.polygon([(458,319),(537,356),(664,356),(738,319),(707,450),(703,518),(598,596),(493,518),(489,451)],'#bc5c32')
        for x in (536,660):
            circ(d,x,425,66,paper,gold,6)
            circ(d,x,425,39,ink);circ(d,x-13,410,11,paper)
        d.polygon([(578,482),(618,482),(598,522)],gold)
        for j in range(4):
            x=535+j*32
            d.arc((x,518,x+27,538),0,180,ink,5)
    elif id in (5,8,13,16,19,24,25,27,29,30):
        rr(d,(361,296,828,567),18,ink,'#95603e',6)
        rr(d,(381,316,808,541),7,'#335457')
        d.polygon([(361,567),(828,567),(880,611),(313,611)],'#354448')
        rr(d,(312,608,881,624),5,deep)
        for i in range(8):
            x=389+i*52
            d.line((x,588,x+33,588),gold,5)
    elif id in (1,2,7,12,14,22,28):
        rr(d,(371,313,836,580),29,'#315457',ink,6)
        d.rectangle((373,355,833,402),ink)
        label(d,(693,480),'17 / FM',39,paper,True)
        rr(d,(414,429,513,514),12,gold,deep,3)
        for i in range(3):d.line((423,449+i*21,503,449+i*21),ink,3)
        rr(d,(447,450,481,492),7,gold,deep,3)
        for j in range(11):circ(d,433+j*31,545,5,paper)
    else:
        rr(d,(371,290,823,601),25,deep,'#9b694c',8)
        rr(d,(396,313,798,505),12,'#293c3d')
        d.line((404,410,789,410),'#5a6660',2)
        for x in (425,772):circ(d,x,555,23,'#966445',paper,3)
        label(d,(595,553),'RADIO  17',22)
    def frame(t):
        im=bg.copy()
        q=ImageDraw.Draw(im,'RGBA')
        t2=min(1,max(0,(t-.15)*1.7))
        if id in (6,9,18,23,26):
            if id==23:
                x=451-int(350*t2**2); y=308-int(285*t2)
                rr(q,(x,y,x+291,y+291),8,paper,deep,2)
                # Deliberately non-scannable prop.
                for i in range(16):
                    for j in range(16):
                        if (i*j+2*i+j**2)%5<2:q.rectangle((x+18+i*16,y+18+j*16,x+33+i*16,y+33+j*16),ink)
            else:
                for x in (536,660):
                    h=int(64*max(0,sin(t*16))**38)
                    if h:q.ellipse((x-52,425-h,x+52,425+h),'#b85530')
        elif id in (5,8,13,16,19,24,25,27,29,30):
            for i in range(5):
                y=341+i*33
                circ(q,410,y,6,gold if t2*5>i else '#819689')
                q.line((430,y,431+int((210+65*cos(i+id))*min(1,max(0,t*8-i))),y),paper,8)
            rr(q,(453,509,733,518),4,deep)
            rr(q,(453,509,454+int(277*t2),518),4,gold)
            label(q,(753,427),str(int(t2*100))+'%',21)
        elif id in (1,2,7,12,14,22,28):
            x=int(256+755*t2)
            for i in range(16):q.line((x+i,280,x+i,603),(255,237,192,185-i*11),2)
            if t>.68:
                circ(q,795,546,58,'#36534a',paper,5)
                q.line((765,544,787,566,823,521),gold,10)
        else:
            if id in (15,21,31):
                label(q,(597,403),('0 : 0' if id==21 else '17:00') if t<.44 else tag,78,paper,True)
            else:
                for i in range(65):
                    x=409+i*6;h=7+55*abs(sin(t*11+i*.5)*cos(i*.1-t*6))
                    q.line((x,407-h,x,407+h),gold if i<t*65 else '#557a77',4)
        if t>.41:
            q.arc((913,375,1221,515),-152,-151+int(383*min(1,(t-.41)*2.5)),red,7)
        # Camera drift with a diagonal strip of window light.
        x=round(246+270*t)
        for j in range(3):
            a=x+j*416
            q.polygon([(a,0),(a+209,0),(a-108,880),(a-317,880)],(250,220,155,15))
        x=round(93+91*t);y=round(54+42*t)
        return im.crop((x,y,x+1280,y+720))
    return frame

def sound(path,dur,seed,e):
    sr=24000;N=dur*sr
    rng=np.random.default_rng(seed)
    track=np.zeros(N)
    base=[43,38,48][e]+[0,2,-2,0][seed%4]
    def note(s,n,l,a,atk=.02):
        k=int(s*sr)
        t=np.arange(min(N-k,int(sr*l)))/sr
        ph=2*pi*440*2**((n-69)/12)*t
        wave1=np.sin(ph+.07*np.sin(14*t))+.23*np.sin(2.003*ph)+.064*np.cos(3.005*ph)
        track[k:k+len(t)]+=a*wave1*(1-np.exp(-t/atk))*np.exp(-3*t/l)*np.minimum(1,(l-t)*5)
    chords=([0,5,3,7,0,5],[0,-2,-5,-2,0,7],[0,5,7,12,5,0])[e]
    for b in range(0,dur,4):
        root=base+chords[b//4]
        for j in [0,7,12,15 if e!=2 else 16]:note(b,root+j,5,.12,.43)
        for i in range(8):
            note(b+i*.5,root+[12,19,24,27 if e!=2 else 28,31][(seed+i*3+b)%5],1.7,.06 if i%2 else .11)
            if i%2==0:note(b+i*.5,root-8,.32,.16)
    # Three notes identify Radio 17, even before the crew recognises the recording.
    if seed in (0,1,6,7,10,11,17,21,26,32):
        for j,key in enumerate((76,79,74)):
            note(1.0+.31*j,key,1.35,.17,.009)
            note(1.28+.31*j,key,1.86,.04,.03)
    noise=rng.normal(size=N)
    t=np.arange(N)/sr
    track+=np.convolve(noise,np.ones(85)/85,mode='same')*.19
    for s in range(0,dur,5):
        track+=noise*.017*np.exp(-((t-s)/.24)**2)
    track*=np.clip(np.minimum(t,dur-t)*1.45,0,1)
    with wave.open(str(path),'wb') as w:
        w.setparams((1,2,sr,N,'NONE',''));w.writeframes((track.clip(-1,1)*23000).astype('<i2').tobytes())

shots=['hero tram roof radio','phone signal radio roof','signal phone map tram','roof phone radio hero','map roof phone tram','roof broadcast phone signal','phone radio signal map','tram phone map roof','map signal tram hero','radio phone map tram','tram map roof broadcast',
'roof radio signal hero','phone tram roof radio','signal radio phone map','radio roof signal broadcast','map tram phone hero','phone signal map roof','radio phone signal tram','signal phone roof map','map phone tram radio','roof signal radio phone','signal map tram roof',
'tram hero map signal','map phone roof tram','phone radio signal hero','radio map signal roof','signal phone map tram','tram phone radio roof','radio signal roof phone','map radio phone hero','roof signal broadcast tram','phone tram map broadcast','radio roof tram broadcast']
def stills():
    # One different clue per playable decision, including the three episode openers.
    for i in range(33):
        if i%11==10:continue
        e=i//11
        if i%11==0:im=city(e,i,['hero','roof','tram'][e])(.46)
        elif i in (4,6,9,13,15,16,19,23,25,26,28,30):im=evidence(e,i,'evidence')(.71)
        else:im=desk(e,i,['signal','phone','radio','map'][i%4])(.74)
        im.resize((896,504),Image.Resampling.LANCZOS).save(OUT/f'frame-{i}.jpg',quality=91)
def render(id):
    e=id//11;dur=24 if id%11 in (0,10) else 20
    dst=OUT/f'{id:02}.mp4'
    with tempfile.TemporaryDirectory() as tmp:
        audio=Path(tmp)/'track.wav'
        sound(audio,dur,id,e)
        p=subprocess.Popen([imageio_ffmpeg.get_ffmpeg_exe(),'-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1280x720','-r',str(FPS),'-i','-','-i',str(audio),'-c:v','libx264','-preset','veryfast','-threads','3','-crf','21','-pix_fmt','yuv420p','-movflags','+faststart','-c:a','aac','-b:a','80k',str(dst)],stdin=subprocess.PIPE)
        N=dur*FPS//4
        sequence=shots[id].split()
        inserts=[None,0,1,1,0,2,1,1,0,1,1,None,0,2,0,2,1,2,0,1,0,0,None,1,1,0,1,2,0,1,1,0,None]
        if inserts[id]!=None:sequence[inserts[id]]='evidence'
        for j,k in enumerate(sequence):
            f=(evidence if k=='evidence' else desk if k in ('phone','map','signal','radio') else city)(e,id,k)
            for i in range(N):
                t=i/N
                im=f(t)
                q=ImageDraw.Draw(im,'RGBA')
                for m in range(56):
                    x=(m*211+182*t)%W;y=(m*147+(-97 if e!=1 else 965)*t)%H
                    if e==1:q.line((x,y,x+3,y+17),(220,229,212,51),1)
                    else:circ(q,x,y,1+m%3,(255,225,171,68))
                if id%11==0 and j==0 and i==26:im.save(OUT/f'cover-{e}.jpg',quality=94)
                a=min(i,N-i,9)/9
                if a<1:q.rectangle((0,0,W,H),(10,18,21,int(255*(1-a))))
                p.stdin.write(im.tobytes())
        p.stdin.close()
        if p.wait():raise RuntimeError('encode')
    print(id,dst.stat().st_size,flush=True)
if __name__=='__main__':
    stills()
    if '--stills' in sys.argv:sys.exit(0)
    with concurrent.futures.ProcessPoolExecutor(4) as pool:
        list(pool.map(render,map(int,sys.argv[1:]) if sys.argv[1:] else range(33)))
