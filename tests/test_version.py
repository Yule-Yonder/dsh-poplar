"""版本号只有一处来源：package.json。pyproject.toml 与已装的包都必须和它一致。"""

import json
import tomllib
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent


def package_version() -> str:
    return json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]


def pyproject_version() -> str:
    with (ROOT / "pyproject.toml").open("rb") as handle:
        return tomllib.load(handle)["project"]["version"]


def test_pyproject_version_matches_package_json() -> None:
    """两处声明必须相等，否则版本号就有了两个来源。"""
    assert pyproject_version() == package_version()


def test_installed_version_matches_declaration() -> None:
    """可编辑安装不会跟着 pyproject.toml 自动变：升了版本号要重新装一次，这条负责提醒。"""
    try:
        installed = version("poplar")
    except PackageNotFoundError:
        pytest.skip("引擎还没装进当前 Python 环境")
    assert installed == pyproject_version()
