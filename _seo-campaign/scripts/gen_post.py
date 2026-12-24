import re, sys, html, json
import os
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
TPL = REPO + "/blog/ship-car-to-college.html"
md_path, slug, date_txt, date_iso, img = sys.argv[1:6]
out_path = f"{REPO}/blog/{slug}.html"
src = open(md_path, encoding="utf-8").read()
meta = dict(re.findall(r'^(\w+): "?(.*?)"?$', src.split("---", 2)[1], re.M))
body = src.split("---", 2)[2]
title = re.search(r"^# (.+)$", body, re.M).group(1).strip()
desc = meta["meta_description"]

def inline(t):
    t = html.escape(t, quote=False)
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"\[(.+?)\]\((.+?)\)", r'<a href="\2">\1</a>', t)
    return t

def convert(section):
    out, lines, mode = [], section.strip().split("\n"), None
    def close():
        nonlocal mode
        if mode: out.append(f"</{mode}>"); mode = None
    for ln in lines:
        s = ln.strip()
        if not s or s == "---": close(); continue
        m_ul = re.match(r"^- (.*)", s); m_ol = re.match(r"^\d+\. (.*)", s)
        if m_ul or m_ol:
            tag = "ul" if m_ul else "ol"
            if mode != tag: close(); out.append(f"<{tag}>"); mode = tag
            out.append(f"<li>{inline((m_ul or m_ol).group(1))}</li>")
        else:
            close(); out.append(f"<p>{inline(s)}</p>")
    close()
    return "\n".join(out)

sections = re.split(r"^## ", body, flags=re.M)
intro = re.sub(r"^# .*\n?", "", sections[0].strip(), count=1, flags=re.M)
prose_parts, faq = [], []
for sec in sections[1:]:
    head, rest = sec.split("\n", 1)
    if head.strip() == "FAQ":
        ls = [x.strip() for x in rest.strip().split("\n") if x.strip() and x.strip() != "---"]
        for i in range(0, len(ls) - 1, 2):
            faq.append((ls[i].strip("*"), ls[i + 1]))
    else:
        prose_parts.append(f"<h2>{inline(head.strip())}</h2>\n" + convert(rest))
prose = convert(intro) + "\n" + "\n".join(prose_parts)

t = open(TPL, encoding="utf-8").read()
old_title = "Shipping a Car to College: Guide for Students and Parents"
old_desc = "Sending a car to campus? How students and parents ship a car to college door-to-door, when to book around semester breaks and how to prep. Free quote."
full_title = title + " | United-Auto Transport"
seo_title = full_title if len(full_title) <= 60 else title  # Google cuts titles past ~60 characters
t = re.sub(r"<title>.*?</title>", lambda m: "<title>" + html.escape(seo_title) + "</title>", t, count=1)
t = t.replace(old_title + " | United-Auto Transport", html.escape(full_title))
tpl_desc = re.search(r'<meta name="description" content="(.*?)"', t).group(1)
t = t.replace(tpl_desc, html.escape(desc))
t = t.replace(old_desc, html.escape(desc))
if not 70 <= len(desc) <= 160:
    print(f"WARNING: meta_description is {len(desc)} characters; keep it between 70 and 160")
t = t.replace("ship-car-to-college", slug)
t = re.sub(r"assets/images/blog/[^\"\s]*?\.webp", f"assets/images/blog/{img}.webp", t)
t = t.replace('"datePublished": "2026-11-14"', f'"datePublished": "{date_iso}"')
t = t.replace("Shipping a Car to College: A Guide for Students and Parents", html.escape(title))
t = t.replace("A Guide for Students and Parents", title)
t = re.sub(r'<link rel="alternate" hreflang="es"[^\n]*\n', "", t)
t = re.sub(r'<p style="margin:0 0 10px;"><a href="../es/blog/[^\n]*\n', "", t)
t = t.replace("Blog · November 14, 2026", f"Blog · {date_txt}")
t = re.sub(r'<img class="post-cover" src="[^"]*" srcset="[^"]*" sizes="[^"]*" alt="[^"]*"',
           f'<img class="post-cover" src="../assets/images/blog/{img}.webp" srcset="../assets/images/blog/{img}-sm.webp 600w, ../assets/images/blog/{img}.webp 1024w" sizes="(max-width: 780px) 100vw, 780px" alt="{html.escape(title)}"', t)
# replace prose block
t = re.sub(r'(<section class="section">\n  <div class="container blog-prose" style="max-width:780px;">\n<img class="post-cover"[^\n]*\n)(.*?)(\n  </div>\n</section>)',
           lambda m: m.group(1) + prose + m.group(3), t, flags=re.S)
# FAQ
faq_html = "\n".join(
    f'      <div class="faq-item{" open" if i == 0 else ""}"><button class="faq-q">{html.escape(q, quote=False)} <svg class="icon chev" width="16" height="16"><use href="#i-chevron"/></svg></button><div class="faq-a"><p>{inline(a)}</p></div></div>'
    for i, (q, a) in enumerate(faq))
t = re.sub(r'(<div class="faq-list">\n).*?(\n    </div>)', lambda m: m.group(1) + faq_html + m.group(2), t, flags=re.S)
faq_ld = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
    {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": re.sub(r"\[(.+?)\]\(.+?\)", r"\1", a)}} for q, a in faq]}
t = re.sub(r'(<script type="application/ld\+json">\n\{\n "@context": "https://schema.org",\n "@type": "FAQPage".*?)(</script>)',
           lambda m: '<script type="application/ld+json">\n' + json.dumps(faq_ld, ensure_ascii=False, indent=1) + "\n" + m.group(2), t, flags=re.S)
t = t.replace('"name": "Shipping a Car to College: A Guide for Students and Parents"', f'"name": {json.dumps(title)}')
open(out_path, "w", encoding="utf-8").write(t)
print("wrote", out_path, len(faq), "faqs", len(prose))
