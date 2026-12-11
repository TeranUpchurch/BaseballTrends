"""Build a local-only test copy with the same layout as an activity-enabled release."""
import json
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import build_public

build_public.SITE=build_public.ROOT/"data/qa/site"
build_public.DIST=build_public.SITE/"dist"
hosting=build_public.SITE/".openai/hosting.json"
hosting.parent.mkdir(parents=True,exist_ok=True)
hosting.write_text(json.dumps({"project_id":"test","d1":"DB"}))
build_public.main()
