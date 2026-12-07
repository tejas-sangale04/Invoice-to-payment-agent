"""Render branded HTML emails using Jinja2."""

import re
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape

TEMPLATE_DIR = Path(__file__).resolve().parent.parent / "templates"

environment = Environment(
    loader=FileSystemLoader(str(TEMPLATE_DIR)),
    autoescape=select_autoescape(["html", "xml"]),
)


def render_supplier_email(subject: str, body: str) -> str:
    """Convert manager-approved email content into branded HTML."""

    template = environment.get_template("supplier_discrepancy.html")

    paragraphs = [
        paragraph.strip()
        for paragraph in re.split(r"\n\s*\n", body.strip())
        if paragraph.strip()
    ]

    return template.render(
        subject=subject,
        paragraphs=paragraphs,
    )