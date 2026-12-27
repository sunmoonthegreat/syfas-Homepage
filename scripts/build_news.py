"""data/*.json 으로 홈페이지 소식 칸(index.html)과 전체 목록 페이지를 다시 만든다.

- 세무뉴스: data/news.json → index.html(NEWS), news.html(NEWS, NEWS-LIST)
- 정부지원금: data/support.json → index.html(SUPPORT), support.html(SUPPORT, SUPPORT-LIST)
  "closes": "YYYY-MM-DD" (신청 마지막 날)을 넣으면 그 날이 지난 뒤 '마감' 표시가 자동으로 붙는다.
  상시 접수 등 마감일이 없는 공고는 생략.
- 미술품 소식: data/art.json → art.html(ART, ART-LIST)  (홈 화면 칸은 2026-11-29 삭제)
- 미술품 전시 이야기(월 1회): data/exhibitions.json → art-exhibitions.html(EXHIBIT, EXHIBIT-LIST)
- 미술품 거래 · 낙찰 정보(월 1회): data/auctions.json → art-market.html(MARKET, MARKET-LIST)
- 에투왈의 미술관 산책(전성일 작가 유튜브, 매주): data/videos.json → art-videos.html(VIDEOS, VIDEOS-FEATURED)
  새 영상은 {"id", "title", "date", "category", "format": "short"|"long", "seconds"(모르면 생략)} 로 추가.

새 항목에는 번호(no)가 자동으로 붙고 json 파일에 저장된다. 한 번 붙은 번호는 바뀌지 않는다.

사용법: python3 scripts/build_news.py
"""
import datetime
import html
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
e = html.escape
# 신청기한이 지났는지는 한국 시간 오늘 날짜로 판단한다 (페이지를 연 날 기준으로는 assets/main.js 가 다시 판단)
TODAY = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date().isoformat()


def closed(item):
    """지원금 항목의 "closes"(신청 마지막 날, YYYY-MM-DD)가 오늘보다 앞이면 마감."""
    return bool(item.get("closes")) and item["closes"] < TODAY


def status_attrs(item):
    if not item.get("closes"):
        return "", ""
    cls = " is-closed" if closed(item) else ""
    badge = '<span class="news-status">마감</span>' if closed(item) else '<span class="news-status" hidden></span>'
    return f'{cls}" data-closes="{e(item["closes"])}', badge

FEEDS = [
    {"data": "data/news.json", "marker": "NEWS", "page": "news.html", "anchor": "news", "home": 6},
    {"data": "data/support.json", "marker": "SUPPORT", "page": "support.html", "anchor": "support", "home": 4},
    {"data": "data/art.json", "marker": "ART", "page": "art.html", "anchor": "art", "home": 0},
    {"data": "data/exhibitions.json", "marker": "EXHIBIT", "page": "art-exhibitions.html", "anchor": "exhibit", "home": 0,
     "facts": [("장소", "venue"), ("기간", "period")], "extra": "period"},
    {"data": "data/auctions.json", "marker": "MARKET", "page": "art-market.html", "anchor": "market", "home": 0,
     "facts": [("경매사", "house"), ("경매일", "sale"), ("결과", "result")]},
]


def dot(date):
    return date.replace("-", ".")


def card(item, feed, on_page):
    anchor = f'{feed["anchor"]}-{item["no"]}'
    title = e(item["title"])
    if item.get("page"):
        title = f'<a href="{e(item["page"])}">{title}</a>'
    elif not on_page:
        title = f'<a href="{feed["page"]}#{anchor}">{title}</a>'
    facts = ""
    rows = []
    if "deadline" in item:
        rows = [("신청기한", item["deadline"]), ("신청기관", item["agency"]), ("신청처", item["apply"])]
    elif "facts" in feed:
        rows = [(label, item[key]) for label, key in feed["facts"] if item.get(key)]
    if rows:
        facts = '\n            <dl class="news-facts">' + "".join(
            f'<div><dt>{k}</dt><dd>{e(v)}</dd></div>' for k, v in rows) + "</dl>"
    id_attr = f' id="{anchor}"' if on_page else ""
    st_cls, badge = status_attrs(item)
    more = ""
    if item.get("page"):
        more = f'\n            <a class="news-detail" href="{e(item["page"])}">해설 전문 보기 →</a>'
    return f'''          <article class="news-item{st_cls}"{id_attr}>
            <div class="news-meta"><span class="news-no">No.{item["no"]}</span>{badge}<span class="news-cat">{e(item["category"])}</span><time datetime="{e(item["date"])}">{dot(e(item["date"]))}</time></div>
            <h3>{title}</h3>
            <p>{e(item["summary"])}</p>{facts}{more}
            <a class="news-source" href="{e(item["url"])}" target="_blank" rel="noopener">출처: {e(item["source"])} →</a>
          </article>'''


def archive(items, feed):
    rows = []
    for i in items:
        key = "deadline" if "deadline" in i else feed.get("extra")
        extra = f'<span class="arc-deadline">{e(i[key])}</span>' if key and i.get(key) else ""
        st_cls, badge = status_attrs(i)
        li = f'<li class="{st_cls.lstrip()}">' if st_cls else "<li>"
        rows.append(
            f'            {li}<a href="#{feed["anchor"]}-{i["no"]}"><span class="arc-no">{i["no"]}</span>'
            f'<span class="arc-date">{dot(e(i["date"]))}</span><span class="arc-cat">{e(i["category"])}</span>'
            f'<span class="arc-title">{badge}{e(i["title"])}</span>{extra}</a></li>')
    return "\n".join(rows)


def fill(text, marker, block):
    """<!-- MARKER:START --> 와 <!-- MARKER:END --> 사이를 block 으로 바꾼다."""
    pattern = rf"(<!-- {marker}:START -->).*?([ \t]*<!-- {marker}:END -->)"
    return re.sub(pattern, lambda m: m.group(1) + "\n" + block + "\n" + m.group(2), text, count=1, flags=re.S)


VIDEOS = {"data": "data/videos.json", "page": "art-videos.html"}
YT = "https://www.youtube.com/watch?v="


def runtime(sec):
    if not sec:
        return ""
    sec = int(sec)
    return f"{sec // 60}:{sec % 60:02d}"


def video_card(v):
    vid = e(v["id"])
    fmt = "short" if v.get("format") == "short" else "long"
    label = "쇼츠" if fmt == "short" else "영상"
    return f'''          <article class="video-card" data-cat="{e(v["category"])}">
            <button class="video-thumb" type="button" data-video="{vid}" data-format="{fmt}" aria-label="{e(v["title"])} 재생">
              <img src="https://i.ytimg.com/vi/{vid}/hqdefault.jpg" alt="" loading="lazy" decoding="async" width="480" height="360">
              <span class="video-play" aria-hidden="true"></span>
              {f'<span class="video-time">{runtime(v.get("seconds"))}</span>' if v.get("seconds") else ""}
            </button>
            <div class="video-body">
              <div class="video-meta"><span class="news-no">No.{v["no"]}</span><span class="news-cat">{e(v["category"])}</span><span class="video-fmt">{label}</span></div>
              <h3>{e(v["title"])}</h3>
              <div class="video-foot"><time datetime="{e(v["date"])}">{dot(e(v["date"]))}</time><a href="{YT}{vid}" target="_blank" rel="noopener">YouTube에서 보기 →</a></div>
            </div>
          </article>'''


def featured(v):
    vid = e(v["id"])
    fmt = "short" if v.get("format") == "short" else "long"
    return f'''          <div class="video-feature-player {fmt}">
            <iframe src="https://www.youtube-nocookie.com/embed/{vid}?rel=0" title="{e(v["title"])}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
          </div>
          <div class="video-feature-text">
            <p class="video-feature-label">최신 영상 · No.{v["no"]}</p>
            <h2>{e(v["title"])}</h2>
            <p class="video-meta"><span class="news-cat">{e(v["category"])}</span><time datetime="{e(v["date"])}">{dot(e(v["date"]))}</time><span>{runtime(v.get("seconds"))}</span></p>
            <a class="btn btn-primary" href="{YT}{vid}" target="_blank" rel="noopener">YouTube에서 보기</a>
          </div>'''


def build_videos(stext):
    items = load(VIDEOS)
    page = ROOT / VIDEOS["page"]
    ptext = page.read_text(encoding="utf-8")
    if items:
        ptext = fill(ptext, "VIDEOS-FEATURED", featured(items[0]))
    ptext = fill(ptext, "VIDEOS", "\n".join(video_card(v) for v in items))
    ptext = re.sub(r'(<span class="video-count">)\d*(</span>)', lambda m: m.group(1) + str(len(items)) + m.group(2), ptext)
    page.write_text(ptext, encoding="utf-8")
    latest = items[0]["date"] if items else ""
    loc = re.escape(f'https://syfas.com/{VIDEOS["page"]}')
    print(f'{VIDEOS["page"]}: {len(items)}건 반영')
    return re.sub(rf"(<loc>{loc}</loc>\s*<lastmod>)[^<]*", lambda m: m.group(1) + latest, stext)


def load(feed):
    path = ROOT / feed["data"]
    items = json.loads(path.read_text(encoding="utf-8"))
    # 번호가 없는 항목은 날짜 순서대로 다음 번호를 받는다
    nxt = max((i.get("no", 0) for i in items), default=0) + 1
    for i in sorted((i for i in items if "no" not in i), key=lambda i: i["date"]):
        i["no"] = nxt
        nxt += 1
    items.sort(key=lambda i: (i["date"], i["no"]), reverse=True)
    path.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return items


def main():
    index = ROOT / "index.html"
    itext = index.read_text(encoding="utf-8")
    sitemap = ROOT / "sitemap.xml"
    stext = sitemap.read_text(encoding="utf-8")

    for feed in FEEDS:
        items = load(feed)
        if feed["home"]:
            itext = fill(itext, feed["marker"], "\n".join(card(i, feed, False) for i in items[:feed["home"]]))

        page = ROOT / feed["page"]
        ptext = page.read_text(encoding="utf-8")
        ptext = fill(ptext, feed["marker"] + "-LIST", archive(items, feed))
        ptext = fill(ptext, feed["marker"], "\n".join(card(i, feed, True) for i in items))
        page.write_text(ptext, encoding="utf-8")

        latest = items[0]["date"] if items else ""
        loc = re.escape(f'https://syfas.com/{feed["page"]}')
        stext = re.sub(rf"(<loc>{loc}</loc>\s*<lastmod>)[^<]*", lambda m: m.group(1) + latest, stext)
        print(f'{feed["page"]}: {len(items)}건 반영 (홈 {min(len(items), feed["home"])}건)')

    stext = build_videos(stext)
    index.write_text(itext, encoding="utf-8")
    sitemap.write_text(stext, encoding="utf-8")


if __name__ == "__main__":
    main()
