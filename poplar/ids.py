"""标识与文本字段的校验。事件、学科地图、卡片共用同一套规则。

标识会用作文件名的一部分（机制笔记、卡片编号），所以不能有路径分隔符、控制字符和
Windows 文件名的非法字符，也不能是 Windows 的保留设备名。机制名称可能带加号、括号甚至
空格（「B+树容量与分表」），这些不拦。
"""

from __future__ import annotations

import re
import unicodedata

from .errors import Code, EngineError

__all__ = [
    "MAX_CARD_ID_LENGTH",
    "MAX_ID_LENGTH",
    "flag",
    "identifier",
    "id_list",
    "optional_text",
    "text",
]

MAX_ID_LENGTH = 80
# 卡片标识是「节点标识-序号」，给序号留出余量。
MAX_CARD_ID_LENGTH = MAX_ID_LENGTH + 10

_BAD_ID_CHARS = re.compile(r'[/\\:*?"<>|\r\n]')
_RESERVED_NAMES = frozenset(
    {"CON", "PRN", "AUX", "NUL", *(f"COM{digit}" for digit in "123456789"), *(f"LPT{digit}" for digit in "123456789")}
)


def text(value: object, field: str, *, code: Code | str = Code.BAD_EVENT) -> str:
    """非空字符串，去掉首尾空白后返回；空或不是字符串就报错。"""
    if not isinstance(value, str) or value.strip() == "":
        raise EngineError(code, f"{field}不能为空", field=field)
    return value.strip()


def optional_text(value: object) -> str | None:
    """可有可无的一段文字：空白或不是字符串都算没有。"""
    return value.strip() if isinstance(value, str) and value.strip() != "" else None


def identifier(value: object, field: str, *, limit: int = MAX_ID_LENGTH, code: Code | str = Code.BAD_EVENT) -> str:
    """标识：先去首尾空白再校验。事件里存的、之后查找用的，都是去空白之后的值。"""
    name = text(value, field)
    stem = name.split(".")[0].upper()
    if (
        len(name) > limit
        or _BAD_ID_CHARS.search(name) is not None
        or any(unicodedata.category(char) == "Cc" for char in name)
        or name in (".", "..")
        or stem in _RESERVED_NAMES
    ):
        raise EngineError(
            code,
            f"{field}「{name}」不能用：不能含控制字符、路径分隔符和 Windows 文件名的非法字符，"
            f"不能是保留设备名，长度不超过 {limit}；建议只用汉字、字母、数字和 -_.",
            field=field,
            value=name,
        )
    return name


def flag(value: object, field: str) -> bool:
    if not isinstance(value, bool):
        raise EngineError(Code.BAD_EVENT, f"{field}必须是 true 或 false", field=field)
    return value


def id_list(value: object, field: str, *, code: Code | str = Code.BAD_EVENT) -> list[str]:
    """一组标识：必须是列表，每项过标识规则。去空白、去空，保持顺序并去重。"""
    if not isinstance(value, list):
        raise EngineError(code, f"{field}必须是一个列表", field=field)
    cleaned: list[str] = []
    for item in value:
        name = identifier(item, field, code=code)
        if name not in cleaned:
            cleaned.append(name)
    return cleaned
