from collect_lab import CACHE, collect
from concurrent.futures import ThreadPoolExecutor

def sources():
    for y in range(2021,2027):
        for kind in ["FF","SI","SL","ST","CU"]:
            yield f"shape-{kind}-{y}.csv",f"pitch-movement?year={y}&min=50&pitch_type={kind}&csv=true"
        yield f"outcomes-{y}.csv",f"leaderboard/pitch-arsenal-stats?year={y}&min=25&csv=true"
        yield f"mix-{y}.csv",f"leaderboard/pitch-arsenals?year={y}&type=n_&min=1&csv=true"
        if y>=2024:
            yield f"batpath-{y}.csv",f"leaderboard/bat-tracking/swing-path-attack-angle?seasonStart={y}&seasonEnd={y}&minSwings=50&csv=true"

def get(pair):
    file,path=pair
    return collect((file,"https://baseballsavant.mlb.com/"+path))

if __name__=="__main__":
    with ThreadPoolExecutor(2) as ex:
        for error in ex.map(get,sources()):
            if error:print(error)
