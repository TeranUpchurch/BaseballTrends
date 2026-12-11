"""Unauthenticated smoke checks for the public read-only website."""
import json
from urllib.request import Request,urlopen
from urllib.error import HTTPError
BASE="https://baseball-trends.relaxedmuffin32.chatgpt.site"
results={}
for path in ("/","/refresh.json","/data/fit.sqlite3","/.git/config","/research/MAINTENANCE.md","/.env"):
    try:
        with urlopen(Request(BASE+path,headers={"User-Agent":"BaseballTrends deployment check"}),timeout=30) as response:
            body=response.read()
            results[path]={"status":response.status,"finalUrl":response.url}
            if path=="/":
                assert response.status==200 and response.url.rstrip("/")==BASE
                assert b"Content-Security-Policy" in body and b"Baseball Trends" in body
                results[path]["securityHeaders"]={key:response.headers.get(key) for key in ("Content-Security-Policy","X-Content-Type-Options","Referrer-Policy","Permissions-Policy")}
            elif path=="/refresh.json":results[path]["asOf"]=json.loads(body)["asOf"]
            else:raise AssertionError("Private-path request unexpectedly succeeded: "+path)
    except HTTPError as error:
        results[path]={"status":error.code}
        if path in ("/","/refresh.json") or error.code!=404:raise
print(json.dumps(results))
