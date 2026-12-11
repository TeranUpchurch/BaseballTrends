"use strict";
const FitModel = (() => {
  function profile(player, preset) {
    return preset === "season" ? (player.ranks ? player : null) : player.tracking?.[preset];
  }
  function buildGroups(players, role, preset) {
    const groups = new Map();
    for (const player of players) {
      const data = profile(player, preset);
      if (player.role !== role || !player.org || !data) continue;
      if (!groups.has(player.org)) groups.set(player.org, {size: 0, sums: data.ranks.map(() => 0), ids: new Set()});
      const group = groups.get(player.org);
      if (group.ids.has(player.id)) continue;
      group.ids.add(player.id);
      group.size++;
      data.ranks.forEach((rank, i) => { group.sums[i] += rank; });
    }
    return groups;
  }
  function compare(player, org, groups, preset, emphasis) {
    const group = groups.get(org);
    const data = profile(player, preset);
    if (!data || !group) return null;
    const self = group.ids ? group.ids.has(player.id) : player.org === org;
    const size = group.size - Number(self);
    if (size < 3) return null;
    const average = group.sums.map((sum, i) => (sum - (self ? data.ranks[i] : 0)) / size);
    const gaps = average.map((rank, i) => Math.abs(rank - data.ranks[i]));
    const weights = Array.isArray(emphasis) ? emphasis : gaps.map((_,i) => i === emphasis ? 3 : 1);
    if (weights.length !== gaps.length || weights.some(w => !Number.isFinite(w) || w < 0)) return null;
    const total = weights.reduce((sum,w) => sum+w,0);
    if (!total) return null;
    const loss = gaps.reduce((sum,gap,i) => sum+gap*weights[i],0);
    return {player, org, average, gaps, size, data, score: 100-loss/total};
  }
  return {profile, buildGroups, compare};
})();
