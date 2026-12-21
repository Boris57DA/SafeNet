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
        for i in range(9):
            x=70+i*26+t*435;y=189+25*sin(i*.68+t*5)-t*94
            f=sin(33*t+i)*6
            q.line((x-8,y-f,x,y,x+8,y-f),C[7],2)
        stamp(im,front,-70-t*194,-35)
        if kind=='tram':stamp(im,car,-892+t*2160,243)
        if kind in ('hero','roof'):
            # Player in a windbreaker and a loose red scarf, seen from behind.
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
    # Three notes mark a new notification.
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

# Each row is a sequence of four shots, timed with the spoken lines.
shots="""feed roof clip prize
prize feed niki code
code twin fake chat
chat niki photo mira
photo crown roof live
live hearts mira crown
code mira cut fake
fake mira file code
file niki crown vote
vote chat cut fake
chat cut timer feed
niki code chat cash
cash niki roof exe
exe chat niki lock
lock twin twin time
time mira file edit
edit timer roof wave
wave mira wave code
code login photo file
file box crown live
chat niki live score
score box bill bill
tram cake timer qr
qr photo cake login
login lock file timer
file cut noise vote
vote cake cake lock
lock chat timer mira
code niki chat file
file chat niki mira
feed time tram timer
time niki twin prize
fake chat cake party""".splitlines()
def crown(q,x,y,r):
    q.polygon([(x+r*a,y+r*b) for a,b in [(-1,-.65),(-.44,-.15),(0,-.96),(.48,-.15),(1,-.65),(.75,.49),(-.76,.49)]],red,deep,3)
    q.line((x-r*.74,y+r*.24,x+r*.74,y+r*.24),gold,4)
    circ(q,x,y-r*.87,5,gold)
def face(q,x,y,t,mira=False,happy=False):
    x+=int(4*sin(7*t));y+=int(5*sin(6*t))
    hair='#532e27' if mira else '#172233'
    skin='#c48057' if mira else '#f7be87'
    if mira:rr(q,(x-95,y-96,x+94,y+121),79,hair)
    rr(q,(x-144,y+68,x+144,y+170),70,red if mira else '#245466')
    rr(q,(x-31,y+38,x+31,y+91),19,'#a85b3e')
    circ(q,x-70,y,15,skin);circ(q,x+70,y,15,skin)
    rr(q,(x-73,y-94,x+73,y+71),61,skin)
    q.arc((x-77,y-100,x+74,y+78),11,84,'#dd8854',6)
    q.pieslice((x-80,y-110,x+80,y+30),175,352,hair)
    q.polygon([(x-74,y-33),(x+50,y-88),(x-28,y-20),(x-23,y-38),(x-69,y-2)],hair)
    if not mira:
        for i in range(5):circ(q,x-53+25*i,y-75-13*sin(i),30,hair)
    for dx in (-32,32):
        a=x+dx; b=y+1
        if abs(t-.54)<.022:q.line((a-10,b,a+10,b),deep,4)
        else:
            circ(q,a,b,11,paper);circ(q,a+3*sin(t*9),b,8,deep);circ(q,a+4,b-3,2,paper)
        q.line((a-12,b-18,a+12,b-19+(1 if dx<0 else -1)*(0 if happy else 6)),hair,5)
    q.line((x+1,y+5,x-3,y+21,x+5,y+22),'#9d5739',3)
    if happy:q.chord((x-20,y+19,x+20,y+49),4,176,deep)
    else:q.arc((x-14,y+35,x+14,y+53),192,353,hair,4)
    for dx in (-46,46):q.line((x+dx,y+92,x+dx*.74,y+142),paper,4)
def thread(e,id,kind,j):
    C=palettes[e]
    bg=gradient(C[0],C[6],(1280,720))
    q=ImageDraw.Draw(bg,'RGBA')
    for i in range(42):
        x=(i*313+id*57)%1280;y=(i*71)%720
        circ(q,x,y,40+(i%6)*16,(254,227,174,10))
    for k in range(-4,19):q.line((k*95,0,k*95-460,720),(248,224,195,18),2)
    for k in range(3):
        q.polygon([(70+478*k,0),(253+478*k,0),(-57+478*k,720),(-240+478*k,720)],(255,235,191,15))
    def frame(t):
        im=bg.copy(); q=ImageDraw.Draw(im,'RGBA')
        u=min(1,t*3);ease=1-(1-u)**3
        x=640+int((t-.5)*[100,-120,48,-64][j])
        y=330+int((1-ease)*105+7*sin(t*6))
        for i in range(8):
            a=90+(i*79)%221 if i%2 else 995+(i*47)%221
            b=((i*203+id*33)-t*156)%890-70
            circ(q,a,b,29,(10,28,40,130))
            label(q,(a,b),['#','@','+','...'][i%4],27,gold)
        rr(q,(x-289,y-215,x+319,y+265),39,(9,24,30,93))
        rr(q,(x-305,y-240,x+305,y+240),38,deep,'#dbc497',4)
        rr(q,(x-285,y-221,x+285,y+220),24,'#fcf0d7')
        nick='@combo.team' if kind in ('fake','prize','exe','cash','code') else '@comboteam'
        if kind in ('niki','clip','live'):nick='@niki'
        if kind in ('mira','wave'):nick='@mira'
        circ(q,x-239,y-183,22,ink)
        label(q,(x-239,y-182),nick[1].upper(),23,gold,True)
        q.text((x-198,y-196),nick,font=font(25,True),fill=ink)
        label(q,(x+229,y-190),'...',35,ink,True)
        rr(q,(x-270,y-147,x+270,y+165),14,C[5])
        for a in range(7):
            q.line((x-242,y-115+a*40,x+242,y-115+a*40),(255,255,255,25),2)
        if kind in ('niki','mira','clip','photo','live','fake','noise'):
            face(q,x,y-6,t,kind=='mira',id in [12,29,31] or kind=='photo')
            if kind=='photo':crown(q,x+165,y-26,65)
            if kind=='fake' and t>.34:
                q.line((x-120,y-108,x+120,y+115),red,17)
                q.line((x-120,y+115,x+120,y-108),red,17)
                circ(q,x-118,y-181,12,None,red,4)
            if kind in ('clip','noise','live'):
                rr(q,(x-244,y-126,x-137,y-83),9,red)
                label(q,(x-190,y-104),'LIVE' if kind=='live' else '0:05',24,paper,True)
                if kind=='noise':
                    for k in range(15):
                        a=y-130+int(270*((t*3+k*.065)%1))
                        q.rectangle((x-248,a,x+248,a+8),(13,36,47,193))
        elif kind in ('cake','box','crown','bill','party'):
            if kind in ('cake','party'):
                for h,c in [(84,ink),(70,'#872f21'),(46,'#db7844'),(34,'#692d28'),(18,'#d99b60'),(8,'#773025'),(0,paper)]:
                    q.ellipse((x-126,y+h-38,x+126,y+h+40),c)
                for k in range(7):circ(q,x-90+30*k,y+int(19*sin(k*1.1)),12,red)
                crown(q,x,y-60+8*cos(t*9),53)
                for k in range(3):
                    a=x+157+k*33;b=y+20-18*sin(t*10+k)
                    q.line((a,b,a,b+88),paper,6)
                    for dx in [-9,0,9]:q.line((a+dx,b-40,a+dx,b,a,b+8),paper,4)
            elif kind=='bill':
                rr(q,(x-123,y-121,x+123,y+132),6,paper)
                for k in range(6):q.line((x-96,y-88+k*15,x+91-(k%2)*76,y-88+k*15),ink,4)
                label(q,(x,y+60),'3.00',55,ink,True)
                q.arc((x-102,y+10,x+102,y+113),-70,int(-69+360*t),red,6)
            elif kind=='box':
                rr(q,(x-162,y-64,x+162,y+118),5,paper)
                rr(q,(x-177,y-86,x+177,y-40),6,gold)
                crown(q,x,y+55,58)
            else:crown(q,x,y+23+10*sin(t*9),131)
        elif kind in ('twin','chat','feed','hearts','vote','file','edit'):
            rows={'twin':['@mira','@mira.','?'],'chat':['@niki','@mira','@comboteam'],'feed':['@comboteam','@combo.team','@niki'],'hearts':['+ 19','+ 257','+ 1000'],'vote':['A   46%','B   54%','?'],'edit':['16:00','16:05','--:--'],'file':['IMG_04','VID_05','VID_08']}[kind]
            for k,txt in enumerate(rows):
                v=max(0,min(1,(t-.14*k)*5))
                if not v:continue
                a=x+int((1-v)**3*105)+(-1)**k*26;b=y-80+89*k
                rr(q,(a-196,b-34,a+196,b+34),17,gold if k==1 else paper)
                circ(q,a-154,b,20,red if k==1 else ink)
                label(q,(a-154,b),str(k+1),21,paper)
                label(q,(a+13,b),txt,31,ink,True)
        elif kind in ('wave','cut','timer'):
            for k in range(66):
                a=x-228+k*7;h=int(7+52*abs(cos(k*.31)*sin(t*12+k*.17)))
                q.line((a,y-28-h,a,y-28+h),gold if k<66*t else paper,4)
            q.line((x-228+458*t,y-120,x-228+458*t,y+50),red,6)
            label(q,(x,y+103),'0:05   /   0:08' if kind!='wave' else '@mira   0:08',37,paper)
        elif kind=='qr':
            rr(q,(x-130,y-120,x+130,y+140),8,paper)
            r=random.Random(938)
            for a in range(19):
                for b in range(19):
                    if r.random()<.54:q.rectangle((x-113+a*12,y-104+b*12,x-103+a*12,y-94+b*12),ink)
            q.line((x-148,y-115+240*t,x+148,y-115+240*t),red,6)
        else:
            tag={'prize':'+ 5000','code':'* * * * * *','cash':'€ ?','lock':'2FA','login':'?','time':'18:00' if t>.5 else '17:00','score':'3 : 2' if t>.5 else '0 : 0','exe':'.EXE'}[kind]
            circ(q,x,y+8,137,deep)
            q.arc((x-133,y-125,x+133,y+141),-90,-89+358*t,gold,7)
            label(q,(x,y+13),tag,42 if kind=='code' else 56,paper,True)
        rr(q,(x-241,y+186,x+236,y+194),4,'#c8b397')
        rr(q,(x-241,y+186,x-239+475*t,y+194),4,red)
        if kind in ('feed','live','chat','hearts','cake','party','prize','photo'):
            for k in range(7):
                v=(t+k/7)%1; a=x+322+50*sin(k+v*5);b=y+216-v*420
                c=red if k%2 else gold
                circ(q,a-9,b,11,c);circ(q,a+9,b,11,c)
                q.polygon([(a-19,b+4),(a+19,b+4),(a,b+25)],c)
        if kind=='party':
            for k in range(100):
                a=(k*177+t*145)%1280;b=(k*213+t*803)%720
                q.line((a,b,a+11*cos(k+12*t),b+9),[red,paper,gold][k%3],6)
        return im
    return frame

def dub(folder,dur,id,language,music,out):
    sr=24000
    with wave.open(str(music)) as w:track=np.frombuffer(w.readframes(w.getnframes()),'<i2').astype(float)*.24
    for part in range(4):
        with wave.open(str(folder/f'{language}-{id}-{part}.wav')) as w:
            samples=np.frombuffer(w.readframes(w.getnframes()),'<i2')
            voice=np.interp(np.arange(0,len(samples),w.getframerate()/sr),np.arange(len(samples)),samples)
        start=int((part*dur/4+.34)*sr)
        assert len(voice)<sr*(dur/4-.4)
        track[start:start+len(voice)]+=voice*.95
    with wave.open(str(out),'wb') as w:
        w.setparams((1,2,sr,0,'NONE',''));w.writeframes(track.clip(-32760,32760).astype('<i2').tobytes())
def render(id):
    e=id//11;dur=24 if id%11 in (0,10) else 20
    folder=Path(sys.argv[1])/'audio'
    with tempfile.TemporaryDirectory() as tmp:
        tmp=Path(tmp);music=tmp/'score.wav'
        sound(music,dur,id,e)
        ff=imageio_ffmpeg.get_ffmpeg_exe()
        p=subprocess.Popen([ff,'-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1280x720','-r',str(FPS),'-i','-','-c:v','libx264','-preset','veryfast','-threads','3','-crf','21','-pix_fmt','yuv420p',str(tmp/'raw.mp4')],stdin=subprocess.PIPE)
        N=dur*FPS//4
        for j,k in enumerate(shots[id].split()):
            f=city(e,id,k) if k in ('roof','tram') else thread(e,id,k,j)
            for i in range(N):
                t=i/N
                im=f(t)
                q=ImageDraw.Draw(im,'RGBA')
                for m in range(45):
                    x=(m*211+182*t)%W;y=(m*147+(-97 if e!=1 else 965)*t)%H
                    if e==1:q.line((x,y,x+3,y+17),(220,229,212,51),1)
                    else:circ(q,x,y,1+m%3,(255,225,171,68))
                if id%11==0 and j==[2,0,1][e] and i==N//2:im.save(OUT/f'cover-{e}.jpg',quality=94)
                if id%11!=10 and j==3 and i==N*3//4:im.resize((896,504),Image.Resampling.LANCZOS).save(OUT/f'frame-{id}.jpg',quality=91)
                a=min(i,N-i,6)/6
                if a<1:q.rectangle((0,0,W,H),(10,18,21,int(255*(1-a))))
                p.stdin.write(im.tobytes())
        p.stdin.close()
        if p.wait():raise RuntimeError('encode')
        for lang in ['bg','en']:
            dub(folder,dur,id,lang,music,tmp/'dub.wav')
            dst=OUT/(f'{id:02}'+('-en' if lang=='en' else '')+'.mp4')
            subprocess.run([ff,'-v','error','-y','-i',str(tmp/'raw.mp4'),'-i',str(tmp/'dub.wav'),'-c:v','copy','-movflags','+faststart','-c:a','aac','-b:a','96k',str(dst)],check=True)
    print(id,dst.stat().st_size,flush=True)
if __name__=='__main__':
    with concurrent.futures.ProcessPoolExecutor(3) as pool:
        list(pool.map(render,map(int,sys.argv[2:]) if sys.argv[2:] else range(33)))
