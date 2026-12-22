"""Publish the blog post scheduled for one date.
Usage: python3 publicar_dia.py YYYY-MM-DD
Creates blog/<slug>.html, adds its card to blog/index.html and its sitemap entry.
Does not commit or push: the caller does that."""
import json, os, re, subprocess, sys
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
day = sys.argv[1]
cal = json.load(open(os.path.join(REPO, "_seo-campaign", "calendario-publicacion.json"), encoding="utf-8"))
entry = next((e for e in cal if e["date"] == day), None)
if not entry:
    print("no post scheduled for", day); sys.exit(0)
if os.path.exists(os.path.join(REPO, "blog", entry["slug"] + ".html")):
    print("already published:", entry["slug"]); sys.exit(0)
md = os.path.join(REPO, "_seo-campaign", entry["md"])
subprocess.run([sys.executable, os.path.join(REPO, "_seo-campaign", "scripts", "gen_post.py"), md,
                entry["slug"], entry["date_txt"], entry["date"], entry["img"]], check=True)
src = open(md, encoding="utf-8").read()
title = re.search(r"^# (.+)$", src, re.M).group(1).strip()
desc = re.search(r'^meta_description: "(.*)"$', src, re.M).group(1)
desc = desc.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
card = (f'      <a class="card blog-card has-img" href="{entry["slug"]}.html"><img class="blog-card-img" '
        f'src="../assets/images/blog/{entry["img"]}-sm.webp" alt="" width="600" height="400" loading="lazy" decoding="async">'
        f'<div class="blog-card-body"><span class="blog-date">{entry["date_txt"]}</span><h3>{title}</h3>'
        f'<p>{desc}</p></div></a>\n')
idx = os.path.join(REPO, "blog", "index.html")
t = open(idx, encoding="utf-8").read()
i = t.index('<a class="card blog-card has-img"')
ls = t.rfind("\n", 0, i) + 1
open(idx, "w", encoding="utf-8").write(t[:ls] + card + t[ls:])
sm = os.path.join(REPO, "sitemap.xml")
s = open(sm, encoding="utf-8").read()
entry_xml = (f"  <url>\n    <loc>https://www.united-autotransport.com/blog/{entry['slug']}.html</loc>\n"
             f"    <lastmod>{entry['date']}</lastmod>\n  </url>\n")
j = s.index("  <url>")
open(sm, "w", encoding="utf-8").write(s[:j] + entry_xml + s[j:])
print("published", entry["slug"])
