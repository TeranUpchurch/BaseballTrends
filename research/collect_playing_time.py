"""Cache team-specific MLB workload outcomes and dated minor-league inputs for private replay."""
from pathlib import Path

CACHE = Path(__file__).resolve().parents[1] / "data/lab/playing-time"
LEVELS = (11, 12, 13, 14, 16)


def jobs(clubs):
    from refresh_daily import API

    def url(year, sport, start, end):
        return (API + f"stats?stats=byDateRange&group=hitting,pitching&sportIds={sport}&season={year}"
                f"&startDate={year}-{start}&endDate={year}-{end}&playerPool=ALL&gameType=R&limit=30000")

    for year in range(2021, 2027):
        for level in LEVELS:
            yield f"mid-{year}-{level}.json", url(year, level, "03-01", "06-30")
    for year in range(2021, 2027):
        for period, start, end in [("spring", "03-01", "06-30"), ("late", "07-02", "10-31")]:
            if year == 2021 and period == "spring":
                continue
            for club in clubs:
                yield f"{period}-{year}-{club}.json", url(year, 1, start, end)+f"&teamId={club}"


if __name__ == "__main__":
    from refresh_daily import SLUGS, download_all
    CACHE.mkdir(exist_ok=True, parents=True)
    download_all(CACHE, list(jobs(sorted(SLUGS))))
