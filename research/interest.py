"""Offline review of named external destinations. Never fetch or publish reports."""
from datetime import date
from urllib.parse import urlsplit


def review(data):
    if set(data) != {"scope", "links", "closed"} or data["scope"] != "manual-private":
        raise ValueError("Expected a private manual review")
    for item in data["links"] + data["closed"]:
        if date.fromisoformat(item["day"]).isoformat() != item["day"]:
            raise ValueError("Expected YYYY-MM-DD")
        url = urlsplit(item["url"])
        if (url.scheme != "https" or url.netloc != "www.mlb.com" or not url.path.strip("/")
                or url.query or url.fragment or not item["source"].strip()
                or type(item["player"]) is not int):
            raise ValueError("Check report provenance")
    for items, extra in ((data["links"], {"clubs"}), (data["closed"], set())):
        for item in items:
            if set(item) != {"player", "day", "source", "url"} | extra:
                raise ValueError("Unexpected review fields")
            if extra and (not item["clubs"] or any(type(c) is not int for c in item["clubs"])):
                raise ValueError("Expected club IDs")
    return data


def interested(data, player, start, cutoff, moved):
    """Include the cutoff day. Close at the earlier of reported agreement or move."""
    def eligible(item):
        return item["player"] == player and start <= item["day"] <= cutoff

    if moved <= cutoff or any(map(eligible, data["closed"])):
        return None
    return {club for item in data["links"] if eligible(item) for club in item["clubs"]}


def shortlist(prices):
    """Top five by annual price, including all ties, before removing closed cases."""
    prices = {p: v for p, v in prices.items() if v is not None}
    if not prices:
        return set()
    limit = sorted(prices.values(), reverse=True)[:5][-1]
    return {pid for pid, price in prices.items() if price >= limit}


def shift(base, clubs, home, linked, factor):
    from math import log
    import numpy as np
    from connections import adjust

    if not linked.issubset(clubs) or (home >= 0 and clubs[home] in linked):
        raise ValueError("Review only external candidates")
    if not linked or factor == 1:
        return base
    delta = np.array([log(factor) if c in linked else 0. for i, c in enumerate(clubs) if i != home])
    return adjust(base, delta, None if home < 0 else home)
