"""Phase 5 figures (PDF and 300 dpi PNG): levels per split, and fusion against the single detectors."""
from __future__ import annotations

from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

from .engine import LEVELS  # noqa: E402

COLORS = {"low": "#c9d3dc", "medium": "#f2c14e", "high": "#e07a3f", "critical": "#b3261e", "unassessed": "#888888"}


def _save(fig, out: Path, name: str) -> list[Path]:
    paths = [out / f"{name}.pdf", out / f"{name}.png"]
    fig.savefig(paths[0], bbox_inches="tight")
    fig.savefig(paths[1], dpi=300, bbox_inches="tight")
    plt.close(fig)
    return paths


def levels(S: dict, out: Path) -> list[Path]:
    rows = [(f"{p}\n{who}", S["splits"][p][f"levels_{who}"]) for p in ("test", "test_unseen", "faults") if p in S["splits"]
            for who in ("honest", "attack") if sum(S["splits"][p][f"levels_{who}"].values())]
    fig, ax = plt.subplots(figsize=(7.5, 3.6))
    for i, (name, c) in enumerate(rows):
        tot, left = sum(c.values()), 0.0
        for l in (*LEVELS, "unassessed"):
            w = c.get(l, 0) / tot
            ax.barh(i, w, left=left, color=COLORS[l], label=l if i == 0 else None)
            left += w
    ax.set_yticks(range(len(rows)), [r[0] for r in rows], fontsize=8)
    ax.set_xlabel("share of sessions")
    ax.set_xlim(0, 1)
    ax.legend(ncol=5, fontsize=8, loc="upper center", bbox_to_anchor=(0.5, 1.15), frameon=False)
    ax.invert_yaxis()
    return _save(fig, out, "figure_1_levels")


def detectors(S: dict, out: Path) -> list[Path]:
    names = ["XGBoost alone", "GRU alone", "Context rules alone", "Any of the three", "Fusion: watch list or alert",
             "Fusion: alert"]
    t = S["splits"].get("test")
    if not t:
        return []
    fig, axes = plt.subplots(1, 2, figsize=(8, 3.2))
    for ax, key, title in ((axes[0], "recall", "attack sessions flagged (test)"),
                           (axes[1], "false_alarm_rate", "honest sessions flagged (test)")):
        v = [100 * (t[key][n] or 0) for n in names]
        ax.barh(range(len(names)), v, color=["#8aa1b4"] * 4 + ["#1f7a4d", "#145238"])
        ax.set_yticks(range(len(names)), names if ax is axes[0] else [""] * len(names), fontsize=8)
        ax.set_title(title, fontsize=9)
        ax.set_xlabel("%")
        ax.invert_yaxis()
        for i, x in enumerate(v):
            ax.text(x, i, f" {x:.{2 if key != 'recall' else 1}f}", va="center", fontsize=7)
    return _save(fig, out, "figure_2_detectors")


def make_all(out: Path, S: dict) -> list[Path]:
    d = out / "figures"
    d.mkdir(exist_ok=True)
    return levels(S, d) + detectors(S, d)
