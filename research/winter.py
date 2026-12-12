"""Pre-move winter features shared by the offline lab and daily rankings."""
def player_signals(p):
    hit=p["role"]=="Hitter"
    starter=p["role"]=="Starter"
    volume=min(p["n"]/350,2.5)-1
    quality=max(-2,min(2,(p["quality"]-(.72 if hit else -4.3))/(.1 if hit else 1.5)))
    return [1,int(hit),int(starter),volume,quality,volume**2,quality**2,int(p["pos"]=="C"),
            *[(r-50)/50 for r in p["ranks"]]]

def signals(rows,p,trade):
    _,hit,sp,volume,quality,*_=player_signals(p)
    result=[]
    for row in rows:
        d,u,q,b,price,listed,w,cont,a,f,l,style=row
        if trade: price=listed=cont=0
        result.append([d,u,q,b,price,listed,w,cont,a,f,l,style,b*volume,b*quality,w*volume,w*quality,
                       u*volume,u*hit,u*sp,b*b-1])
    return result

MARKET=[1,3,4,5,6,8,9,12,13,14,15]
RISK=[-2.884102,.010068,-.105416,-.092082,-.173669,-.065121,-.007779,-.075854,.016208,-.000118,-.055724]

def experiment(training,trade):
    from destinations import train
    return train(training,[1] if trade else MARKET,.1 if trade else .5,20,65,.12)

def components(x,w):
    return [round(sum(x[j]*w[j] for j in indices)*10000) for indices in
            [[0,1,2,10],[3,4,5,12,13],[6,7,14,15],[8,9],[11]]]

def inclination(p):
    import math
    logit=sum(a*b for a,b in zip(RISK,player_signals(p)))
    return round(100000/(1+math.exp(-logit)))
