"use strict";

const TransactionModel = (() => {
  function create(snapshot) {
    const players = snapshot.players;
    const cache = new Map();
    const memberships = new Map();
    const coverage = snapshot.transactionCoverage || {};

    function rosterBefore(date) {
      if (!memberships.has(date)) {
        const roster = snapshot.transactionBaseline
          ? new Map(Object.entries(snapshot.transactionBaseline).map(([id,org])=>[Number(id),org]))
          : new Map(players.filter(p => p.members[0]).map(p => [p.id,p.members[0]]));
        for (const [when,,pid,org] of snapshot.membershipEvents || []) {
          if (when >= date) break;
          if (org) roster.set(pid,org);
          else roster.delete(pid);
        }
        memberships.set(date,roster);
      }
      return memberships.get(date);
    }

    // Pre-move reviews exclude the event date. Roster snapshots include it.
    function acquisitionFilter(date,days,inclusive=false) {
      const cutoff=inclusive?new Date(Date.parse(date)+86400000).toISOString().slice(0,10):date;
      const tenure=days==="tenure";
      const start=tenure?null:new Date(Date.parse(cutoff)-Number(days)*86400000).toISOString().slice(0,10);
      return p=>{
        const moves=p.acquisitions||[];
        const pool=tenure&&p.tenureMoves?moves.concat(p.tenureMoves):moves;
        return pool.filter(a=>a.date<cutoff && a.date>=(tenure?snapshot.leadership?.[a.org]?.start:start));
      };
    }

    function groups(player,date,preset,basis,days,scope,only=null) {
      if (date <= coverage.baselineDate || date <= coverage.performanceThrough) return new Map();
      const level = scope === "level" && !["NPB","KBO"].includes(player.level) ? player.level : ["mlb","milb"].includes(scope)?scope:"*";
      const wide=typeof WideFit!=="undefined"&&WideFit.labels[preset];
      const key = [date,preset,player.role,level,basis,days,wide?profileKey(player):"",only].join("/");
      if (cache.has(key)) return cache.get(key);
      let contributors = players.filter(p => p.role === player.role && FitModel.inLevel(p,level));
      if (basis === "acquisitions") {
        const acquisitions = acquisitionFilter(date,days);
        contributors = contributors.flatMap(p => {
          const orgs = new Set(acquisitions(p).map(a => a.org));
          return [...orgs].map(org => ({...p,org}));
        });
      } else {
        const roster = rosterBefore(date);
        contributors = contributors.map(p => ({...p,org:roster.get(p.id)}));
      }
      if(only)contributors=contributors.filter(q=>q.org===only);
      if(wide&&cache.size>20)cache.clear();
      const result = wide?WideFit.build(contributors,player,preset,basis==="neighbors"):FitModel.buildGroups(contributors,player.role,preset,basis==="neighbors");
      cache.set(key,result);
      return result;
    }

    function assess(player,event,preset,weights,days,scope,selected="system") {
      if (!event.arrival || !event.toOrg) return {reason:"This transaction does not add a player to a new organization."};
      if (event.date <= coverage.performanceThrough || event.date <= coverage.baselineDate) {
        return {reason:"Pre-move scoring begins after the 2026 regular season and the first saved roster."};
      }
      const result = {};
      for (const basis of new Set(["system","acquisitions",selected])) {
        const pool = groups(player,event.date,preset,basis,days,scope);
        const rankings = Object.keys(snapshot.orgs).map(id => typeof WideFit!=="undefined"&&WideFit.labels[preset]?WideFit.match(player,Number(id),pool,weights):FitModel.compare(player,Number(id),pool,preset,weights))
          .filter(Boolean).sort((a,b) => b.score-a.score || a.org-b.org);
        if(event.type==="Trade"||event.type==="Signed as Free Agent")result[basis+"Best"]=rankings.slice(0,10);
        const match = rankings.find(row => row.org === event.toOrg);
        if (match) {
          // Equal scores share the best occupied rank.
          result[basis] = {...match,rank:1+rankings.filter(row => row.score > match.score+1e-8).length,total:rankings.length};
        }
      }
      return result;
    }

    return {groups,assess,acquisitionFilter,clear:() => cache.clear()};
  }
  return {create};
})();
