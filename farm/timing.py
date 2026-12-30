"""Word times measured from the sung track, moved onto the final edit (intro clip + song, one empty bar removed)."""
import json,os
OFF,CUT,BAR=5.68,30.66,1.905          # song starts at OFF; the empty bar at CUT is taken out
INTRO="Come@0.12 on,@0.38 come@0.94 on,@1.18 gather@1.62 around!@1.98-2.50 | The@2.56 silliest@2.94 parade@3.60 is@4.06 coming@4.36 to@4.68 town!@5.00-5.50"
SONG="""Moo@0.20 moo@0.60 moo,@0.86 here@1.18 comes@1.36 Benny!@1.60-2.02 | Wiggling@2.10 his@2.38 tail@2.54 like@2.70 there's@2.84 no@3.04 tomorrow!@3.24-3.80
Left@3.88 foot,@4.16 right@4.44 foot,@4.68 spin@4.96 around,@5.20-5.66 | Benny@5.76 the@6.10 cow@6.36 is@6.56 the@6.70 silliest@6.82 in@7.12 town!@7.34-7.70
Oink@7.80 oink@8.10 oink,@8.36 here@8.82 comes@8.96 Penny!@9.20-9.64 | Doing@9.70 a@10.02 dance@10.18 that's@10.42 super@10.74 funny!@11.00-11.46
Wiggle@11.52 your@11.86 nose,@12.06 shake@12.50 your@12.76 feet,@13.00-13.30 | Penny@13.40 the@13.76 pig@13.96 has@14.16 the@14.32 silliest@14.44 beat!@14.92-15.32
Quack@15.42 quack@15.66 quack,@15.90 here@16.40 comes@16.60 Daisy!@16.84-17.26 | Waddling@17.32 around@17.66 like@18.06 she's@18.28 going@18.50 crazy!@18.70-19.06
Flap@19.12 your@19.46 wings@19.68 and@19.96 turn@20.18 around,@20.42-20.92 | The@20.98 dancing@21.18 duck@21.54 is@21.78 the@21.94 best@22.08 in@22.30 town!@22.56-22.92
Ribbit@23.02 ribbit,@23.48 Freddy@23.98 jumps@24.20 high!@24.46-24.84 | Charlie@24.90 the@25.24 horse@25.40 goes@25.66 trotting@25.88 by!@26.34-26.70
Everybody@26.76 dance,@27.18 everybody@27.70 cheer!@28.12-28.48 | The@28.52 silly@28.70 farm@29.02 parade@29.22 is@29.52 finally@29.70 here!@30.00-30.52
Moo@32.58 and@32.88 oink@33.04 and@33.34 quack@33.50 and@33.84 neigh!@33.98-34.38 | Everybody@34.44 dance@34.84 the@35.18 farm@35.40 parade!@35.68-36.12
Clap@36.40 your@36.64 hands@36.82 and@37.10 stomp@37.30 your@37.52 feet!@37.76-38.02 | The@38.10 silly@38.24 farm@38.50 has@38.72 the@39.00 silliest@39.20 beat!@39.64-40.00"""
def lines(txt,f):
    out=[]
    for l in txt.replace('\n','|').split('|'):
        w=[]
        for k in l.split():
            a,t=k.rsplit('@',1); t=t.split('-'); w.append([a,f(float(t[0])),f(float(t[1])) if len(t)>1 else None])
        for i in range(len(w)-1): w[i][2]=w[i+1][1]
        out.append(w)
    return out
mv=lambda t: round(t+OFF-(BAR if t>CUT else 0),3)
L=lines(INTRO,lambda t:t)+lines(SONG,mv)
json.dump({'w':1080,'h':1920,'fps':30,'dur':44.9,'lines':L},open(os.path.dirname(os.path.abspath(__file__))+'/timing.json','w'))
print(len(L),L[-1][-1])
