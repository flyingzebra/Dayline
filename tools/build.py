"""Bundle the static entry point into one offline HTML file using Python 3."""
import argparse
import base64
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def inline_style(match):
    css = (ROOT / match[1]).read_text(encoding="utf-8")
    for path in (ROOT / "res").glob("*.woff"):
        content = base64.b64encode(path.read_bytes()).decode("ascii")
        css = css.replace(f'url("{path.name}")', f'url("data:font/woff;base64,{content}")')
    licence = (ROOT / "docs" / "Inter-Licence.txt").read_text(encoding="utf-8")
    return f"<style>\n/* {licence} */\n{css}</style>"


def inline_script(match):
    source = (ROOT / match[1]).read_text(encoding="utf-8")
    if match[1] == "res/pako.min.js":
        licence = (ROOT / "docs" / "Pako-Licence.txt").read_text(encoding="utf-8")
        source = f"/* {licence} */\n{source}\n"
    if "</script" in source.lower():
        raise ValueError(f"Unexpected closing script tag in {match[1]}")
    return f"<script>\n// {match[1]}\n{source}</script>"


def build(tests=False):
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    html = re.sub(r'<link rel="stylesheet" href="(res/.*?\.css)">', inline_style, html)
    html = re.sub(r'<script src="(res/.*?\.js)"></script>', inline_script, html)
    destination = ROOT / "Dayline.html"
    if tests:
        # Keep test state separate even when both files share a browser origin.
        html = html.replace('"dayline.local.v1"', '"dayline.test.v1"')
        setup = '<script>localStorage.removeItem("dayline.test.v1");</script>'
        html = html.replace("<body>", "<body>" + setup)
        suite = (ROOT / "tests" / "interface.js").read_text(encoding="utf-8")
        html = html.replace("</body>", f"<script>\n{suite}</script>\n</body>")
        destination = ROOT / "Dayline.tests.html"
    destination.write_text(html, encoding="utf-8")
    print(destination)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tests", action="store_true", help="Generate the isolated interface test page")
    build(parser.parse_args().tests)
