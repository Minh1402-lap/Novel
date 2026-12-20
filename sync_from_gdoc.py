import argparse
import json
import os
import re
import shutil
import subprocess
from datetime import date

DEFAULT_NOVEL = "hoa-anh-nhung-ke-khong-co-ten"
NEW_NOVEL = "hoa_anh_menh_lenh_cuoi_cung"
QUOC_CHI_NOVEL = "HOA_ANH_QUOC_CHI_TRONG_KHI"
SECOND_MASK_NOVEL = "hoa-anh-chiec-mat-na-thu-hai"
STORM_MASK_NOVEL = "hoa-anh-bao-ngam-duoi-mat-na"

def chapter_id(novel, number):
    return f"ch-{number:03d}" if novel == DEFAULT_NOVEL else f"{novel}-ch-{number:03d}"

DOC_ID = "1NqicGbBAaJiF-UhK2AmLwZWjclcjdQD4owY2VdLzteg"
READER_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(READER_DIR, "data")
CH_DIR = os.path.join(DATA_DIR, "chapters")

SUMMARY_CHAPTERS = [
    (1, "Người chết không cần tên", "arc-01"),
    (2, "Bốn tuần không có nhiệm vụ", "arc-01"),
    (3, "Nơi trời không bao giờ tạnh mưa", "arc-01"),
    (4, "Người được phép nói dối", "arc-01"),
    (5, "Chó săn không sủa", "arc-01"),
    (6, "Mệnh lệnh loại bỏ", "arc-01"),
    (7, "Bài học đầu tiên của Ám Bộ", "arc-01"),
    (8, "Chiến thắng không thuộc về kẻ mạnh nhất", "arc-01"),
    (9, "Đừng chạm vào mặt nạ của ta", "arc-01"),
    (10, "Những người không được tha thứ", "arc-01"),
    (11, "Một thế hệ mới", "arc-01"),
]

CH_HEADER_RE = re.compile(r"^(?:#{1,4}\s*)?Chương\s+(\d+)\s*(?:[:—–-])\s*(.+)$")
ROMAN_RE = re.compile(r"^(?:#{1,4}\s*)?((?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII|XIII|XIV|XV)\.\s+.+)$")
ENDING_RE = re.compile(r"^\*{0,2}(Hết chương\s+\d+[^*]*)\*{0,2}$")
DIVIDER_RE = re.compile(r"^(?:\\?\*\\?\*\\?\*|---|===)$")


def clean_markdown_escapes(text: str) -> str:
    return (
        text.replace(r"\*", "*")
        .replace(r"\#", "#")
        .replace(r"\_", "_")
        .replace(r"\[", "[")
        .replace(r"\]", "]")
    )


def assign_arc(ch_num: int) -> str:
    if ch_num <= 11:
        return "arc-01"
    if ch_num <= 14:
        return "arc-02"
    return "arc-03"


def fetch_archive_text() -> list[str]:
    gdocs_bin = shutil.which("gdocs") or "gdocs"
    proc = subprocess.run(
        [gdocs_bin, "readonly", "read", DOC_ID, "--tab", "t.0", "--comments=false"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    return [line.rstrip("\r\n") for line in proc.stdout.splitlines()]


def detect_full_chapters(lines: list[str]) -> list[dict]:
    # Start scanning only after the summary dossier section ("## NGUYÊN VĂN CHƯƠNG")
    start_scan = 0
    for i, line in enumerate(lines):
        if line.strip().startswith("## NGUYÊN VĂN CHƯƠNG"):
            start_scan = i
            break

    found = []
    for i in range(start_scan, len(lines)):
        s = clean_markdown_escapes(lines[i].strip())
        m = CH_HEADER_RE.match(s)
        if m:
            num = int(m.group(1))
            title = m.group(2).strip()
            found.append({"number": num, "title": title, "start_idx": i})

    for idx, item in enumerate(found):
        item["end_idx"] = found[idx + 1]["start_idx"] if idx + 1 < len(found) else len(lines)
        item["arcId"] = assign_arc(item["number"])
    return found


def parse_chapter(lines: list[str], spec: dict, novel: str = DEFAULT_NOVEL) -> dict:
    num = spec["number"]
    ch_id = chapter_id(novel, num)
    slice_lines = lines[spec["start_idx"] : spec["end_idx"]]

    sections = []
    current_section = {"id": "sec-1", "order": 1, "heading": None, "blocks": []}
    ending_line = None
    word_count = 0

    for idx, line in enumerate(slice_lines):
        s = line.strip()
        if not s:
            continue
        if idx == 0 and "Chương " in s:
            continue
        if s.startswith("## NGUYÊN VĂN CHƯƠNG"):
            continue
        if s in ("Hỏa Ảnh: Những kẻ không có tên", "# HỎA ẢNH: NHỮNG KẺ KHÔNG CÓ TÊN", r"\# HỎA ẢNH: NHỮNG KẺ KHÔNG CÓ TÊN"):
            continue

        s_clean = clean_markdown_escapes(s)

        m_end = ENDING_RE.match(s_clean)
        if m_end:
            ending_line = m_end.group(1).strip()
            continue

        if DIVIDER_RE.match(s) or DIVIDER_RE.match(s_clean):
            current_section["blocks"].append({"type": "scene_break", "marker": "***"})
            continue

        m_rom = ROMAN_RE.match(s_clean)
        if m_rom:
            heading_text = m_rom.group(1).strip()
            if current_section["blocks"] or current_section["heading"] is not None:
                sections.append(current_section)
                sec_order = len(sections) + 1
                current_section = {
                    "id": f"sec-{sec_order}",
                    "order": sec_order,
                    "heading": heading_text,
                    "blocks": [],
                }
            else:
                current_section["heading"] = heading_text
            continue

        current_section["blocks"].append({"type": "paragraph", "text": s_clean})
        word_count += len(s_clean.split())

    if current_section["blocks"] or current_section["heading"] is not None:
        sections.append(current_section)

    return {
        "id": ch_id,
        "storyId": novel,
        "number": num,
        "title": spec["title"],
        "arcId": spec["arcId"] if novel == DEFAULT_NOVEL else "arc-01",
        "availability": "verified_prose",
        "wordCount": word_count,
        "source": {
            "docId": DOC_ID if novel == DEFAULT_NOVEL else None,
            "tabId": "t.0" if novel == DEFAULT_NOVEL else None,
            "verifiedAt": date.today().isoformat(),
        },
        "sections": sections,
        "endingLine": ending_line,
    }


def main():
    parser = argparse.ArgumentParser(description="Sync verified chapters from Google Doc into reader JSON.")
    parser.add_argument("--novel", choices=[DEFAULT_NOVEL, NEW_NOVEL, QUOC_CHI_NOVEL, SECOND_MASK_NOVEL, STORM_MASK_NOVEL], default=STORM_MASK_NOVEL)
    parser.add_argument("--input", help="Optional local Chapter Archive text export path.")
    args = parser.parse_args()

    os.makedirs(CH_DIR, exist_ok=True)
    if args.input:
        with open(args.input, "r", encoding="utf-8") as f:
            lines = [l.rstrip("\r\n") for l in f]
    else:
        if args.novel != DEFAULT_NOVEL:
            parser.error("This novel requires a local --input file")
        lines = fetch_archive_text()

    specs = detect_full_chapters(lines)
    if not specs:
        raise RuntimeError("Không tìm thấy chương nguyên văn nào trong Chapter Archive.")

    # When syncing from a local --input file (e.g., a single new chapter),
    # preload existing verified chapter JSONs on disk so older chapters are preserved.
    library_path = os.path.join(DATA_DIR, "library.json")
    with open(library_path, encoding="utf-8") as existing_file:
        previous_library = json.load(existing_file)
    chapters_bundle = {}
    for fname in sorted(os.listdir(CH_DIR)):
        if fname.endswith(".json"):
            fpath = os.path.join(CH_DIR, fname)
            try:
                with open(fpath, "r", encoding="utf-8") as ef:
                    edata = json.load(ef)
                if edata.get("id") and edata.get("number"):
                    chapters_bundle[edata["id"]] = edata
            except Exception:
                pass

    for spec in specs:
        ch_data = parse_chapter(lines, spec, args.novel)
        ch_id = ch_data["id"]
        ch_path = os.path.join(CH_DIR, f"{ch_id}.json")
        if os.path.exists(ch_path):
            try:
                with open(ch_path, "r", encoding="utf-8") as old_f:
                    old_data = json.load(old_f)
                old_imgs = [
                    b
                    for sec in old_data.get("sections", [])
                    for b in sec.get("blocks", [])
                    if b.get("type") == "image"
                ]
                if old_imgs and ch_data["sections"]:
                    ch_data["sections"][0]["blocks"] = old_imgs + ch_data["sections"][0]["blocks"]
            except Exception:
                pass
        with open(ch_path, "w", encoding="utf-8") as f:
            json.dump(ch_data, f, ensure_ascii=False, indent=2)

        chapters_bundle[ch_id] = ch_data

    ordered_chapters = sorted((c for c in chapters_bundle.values() if c["storyId"] == args.novel), key=lambda c: c["number"])
    full_nums = {c["number"] for c in ordered_chapters}
    missing_summary_nums = [num for num, _, _ in SUMMARY_CHAPTERS if num not in full_nums]
    chapters_meta = []
    arc3_ids = []

    for num, title, arc_id in (SUMMARY_CHAPTERS if args.novel == DEFAULT_NOVEL else []):
        if num in full_nums:
            continue
        chapters_meta.append({
            "id": f"ch-{num:03d}",
            "number": num,
            "title": title,
            "arcId": arc_id,
            "availability": "summary_only",
            "sectionCount": 0,
            "wordCount": 0,
            "dataPath": None,
        })

    for ch_data in ordered_chapters:
        ch_id = ch_data["id"]
        chapters_meta.append({
            "id": ch_id,
            "number": ch_data["number"],
            "title": ch_data["title"],
            "arcId": ch_data["arcId"],
            "availability": "verified_prose",
            "sectionCount": len(ch_data["sections"]),
            "wordCount": ch_data["wordCount"],
            "dataPath": f"data/chapters/{ch_id}.json",
        })
        if ch_data["arcId"] == "arc-03":
            arc3_ids.append(ch_id)

    chapters_meta.sort(key=lambda c: c["number"])

    first_num = ordered_chapters[0]["number"]
    latest_num = ordered_chapters[-1]["number"]
    next_num = latest_num + 1
    summary_note = (
        f"Chương {', '.join(f'{n:02d}' for n in missing_summary_nums)} hiện chỉ có hồ sơ tóm tắt trong Google Doc, chưa có nguyên văn; "
        if missing_summary_nums
        else ""
    )
    arc1_note = (
        f"Chương {', '.join(f'{n:02d}' for n in missing_summary_nums)} hiện mới có hồ sơ tóm tắt; các chương còn lại đã có nguyên văn đầy đủ."
        if missing_summary_nums
        else "Nguyên văn đầy đủ đã xác minh từ Google Doc."
    )

    library_data = {
        "schemaVersion": "1.0.0",
        "isPreviewBuild": True,
        "previewNotice": (
            f"Bản xem trước giao diện đọc truyện. Bộ truyện đang cập nhật (chương tiếp theo: {next_num}). "
            f"{summary_note}"
            f"Chương {first_num}–{latest_num} là nguyên văn đã xác minh."
        ),
        "stories": [
            {
                "id": "hoa-anh-nhung-ke-khong-co-ten",
                "title": "Hỏa Ảnh: Những kẻ không có tên",
                "subtitle": "Hồ sơ tác chiến đội Hồ — Phân bộ Tác chiến đặc biệt ANBU",
                "status": "ongoing",
                "statusLabel": f"Đang cập nhật • Đã xác minh nguyên văn Ch. {first_num}–{latest_num}",
                "sourceDocUrl": f"https://docs.google.com/document/d/{DOC_ID}/edit",
                "latestVerifiedChapter": latest_num,
                "nextChapter": next_num,
                "verifiedFullTextRange": f"{first_num}–{latest_num}",
                "summaryOnlyRange": ", ".join(f"{n:02d}" for n in missing_summary_nums) if missing_summary_nums else None,
                "tags": ["Naruto", "ANBU", "Chiến tranh tối", "Tâm lý"],
                "synopsis": (
                    "Theo chân Kurose Ren (mật danh Hồ), jōnin xuất thân dân thường chỉ huy đội phản ứng nhanh "
                    "của ANBU Konoha, giữa những cuộc chiến không tên, mệnh lệnh mật và cái giá phải trả của người còn sống."
                ),
                "arcs": [
                    {
                        "id": "arc-01",
                        "order": 1,
                        "title": "Phần I — Những kẻ không có tên",
                        "note": arc1_note,
                        "chapterIds": [f"ch-{n:03d}" for n in range(1, 12)],
                    },
                    {
                        "id": "arc-02",
                        "order": 2,
                        "title": "Phần II — Kỳ thi Chūnin & Biến cố Konoha",
                        "note": "Nguyên văn đầy đủ đã xác minh từ Google Doc.",
                        "chapterIds": ["ch-012", "ch-013", "ch-014"],
                    },
                    {
                        "id": "arc-03",
                        "order": 3,
                        "title": "Phần III — Hậu tang lễ & Bóng tối mây đỏ",
                        "note": f"Nguyên văn đầy đủ đã đối chiếu với bản lưu trữ truyện (tới Chương {latest_num}).",
                        "chapterIds": arc3_ids,
                    },
                ],
                "chapters": chapters_meta,
            }
        ],
    }

    if args.novel != DEFAULT_NOVEL:
        story = {
            "id": args.novel,
            "title": "Hỏa Ảnh: Mệnh lệnh cuối cùng",
            "subtitle": "Kurogane Jin — Hắc Lang",
            "status": "ongoing",
            "statusLabel": f"Đang cập nhật · Đã có {len(ordered_chapters)} chương",
            "sourceDocUrl": None,
            "latestVerifiedChapter": latest_num,
            "nextChapter": next_num,
            "verifiedFullTextRange": f"{first_num}–{latest_num}",
            "summaryOnlyRange": None,
            "tags": ["Naruto", "ANBU", "Chiến tranh", "Hài hước đen"],
            "synopsis": "Kurogane Jin, cựu chỉ huy ANBU đã chết trong Đại chiến III, bị triệu hồi giữa Đại chiến IV. Người lính trở về vẫn phải nghe lệnh — kể cả khi mệnh lệnh đến từ kẻ thù.",
            "arcs": [{"id": "arc-01", "order": 1, "title": "Phần I · Người chết trở về", "note": "Nguyên văn đã xác minh từ bản thảo.", "chapterIds": [c["id"] for c in ordered_chapters]}],
            "chapters": chapters_meta,
        }
        if args.novel == QUOC_CHI_NOVEL:
            story.update({
                "title": "Hỏa Ảnh: Quốc Chi Trọng Khí",
                "subtitle": "Kisaragi Souma · Chiến lực chiến lược Konoha",
                "tags": ["Naruto", "Quân sự", "Chính trị", "Chiến đấu"],
                "synopsis": "Một thượng nhẫn muốn làm giàu, một cố vấn khiến Hokage phải dè chừng mỗi lần trao binh quyền. Giữa thời bình mong manh, Kisaragi Souma trở về Konoha đúng ngày một cậu bé thi tốt nghiệp.",
                "arcs": [{"id": "arc-01", "order": 1, "title": "Phần I · Những ngày thời bình", "note": "Nguyên văn đã đối chiếu bản lưu cục bộ.", "chapterIds": [c["id"] for c in ordered_chapters]}],
            })
        if args.novel == SECOND_MASK_NOVEL:
            story.update({
                "title": "Hỏa Ảnh: Chiếc Mặt Nạ Thứ Hai",
                "subtitle": "Kirishima Shun (Lân) · Phó tổng chỉ huy ANBU phụ trách tác chiến",
                "tags": ["Naruto", "ANBU", "Cấm thuật", "Chiến đấu", "Hài hước"],
                "synopsis": "Dưới chiếc mặt nạ Kỳ Lân trắng–xám, Phó tổng chỉ huy Lân là “dân chơi cấm thuật” khiến cả ANBU lẫn địch ngoài biên giới phải dè chừng. Giữa ngày chia Đội 7, một vụ phục kích mang dấu mực mật nội bộ Konoha kéo ông vào cuộc săn chuột cống ngay dưới ánh sáng ban ngày.",
                "arcs": [{"id": "arc-01", "order": 1, "title": "Phần I · Bóng Kỳ Lân dưới tán rừng tây", "note": "Nguyên văn bản khởi tạo lại đã đối chiếu bản lưu cục bộ.", "chapterIds": [c["id"] for c in ordered_chapters]}],
            })
        if args.novel == STORM_MASK_NOVEL:
            story.update({
                "title": "Hỏa Ảnh: Bão Ngầm Dưới Mặt Nạ",
                "subtitle": "Tachibana Kōya (Hổ) · Đội trưởng Tiểu đội Xung Kích ANBU",
                "tags": ["Naruto", "ANBU", "Grimdark", "Hài đen", "Chiến đấu"],
                "synopsis": "Bảy năm làm lưỡi đao trong bóng tối, Tachibana Kōya mang mặt nạ Bạch Hổ bước từ vị trí đao phủ lên ghế chỉ huy ngay trước thềm Kỳ thi Chūnin — nơi không có anh hùng hay danh tính, chỉ có mệnh lệnh, máu lạnh và những cơn bão điện giật nát mọi ảo tưởng.",
                "arcs": [{"id": "arc-01", "order": 1, "title": "Phần I · Bão Ngầm Dưới Mặt Nạ", "note": "Nguyên văn đã xác minh từ bản lưu cục bộ.", "chapterIds": [c["id"] for c in ordered_chapters]}],
            })
        for chapter in ordered_chapters:
            chapter["arcId"] = "arc-01"
        for meta in chapters_meta:
            meta["arcId"] = "arc-01"
    else:
        story = library_data["stories"][0]
    stories = previous_library["stories"]
    library_data["stories"] = [story if item["id"] == args.novel else item for item in stories]
    if not any(item["id"] == args.novel for item in stories):
        library_data["stories"].append(story)
    library_data["previewNotice"] = "Thư viện truyện đang cập nhật. Chọn một bộ truyện để đọc các chương nguyên văn đã xác minh."

    with open(os.path.join(DATA_DIR, "library.json"), "w", encoding="utf-8") as f:
        json.dump(library_data, f, ensure_ascii=False, indent=2)

    with open(os.path.join(DATA_DIR, "bundle.js"), "w", encoding="utf-8") as f:
        f.write("window.__READER_BUNDLE__ = ")
        json.dump({"library": library_data, "chapters": chapters_bundle}, f, ensure_ascii=False)
        f.write(";\n")

    print(f"Synced Ch.{first_num}-{latest_num} ({len(specs)} full chapters):")
    for d in ordered_chapters:
        ch_id = d["id"]
        print(f"  {ch_id}: {d['title']} | sections={len(d['sections'])} | words={d['wordCount']} | ending={d['endingLine']!r}")


if __name__ == "__main__":
    main()
