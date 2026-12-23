package com.example.examdrill.common;

import java.util.Map;

/**
 * 请求参数校验：与前端约定一致的提示文案，避免把校验逻辑散落在各处。
 */
public final class Req {

    private Req() {
    }

    public static Map<String, Object> body(Map<String, Object> body) {
        if (body == null) {
            throw new ApiException("请提交 JSON 对象");
        }
        return body;
    }

    public static String text(Map<String, Object> data, String key, String label, int maximum, boolean required) {
        Object raw = data.get(key);
        if (raw != null && !(raw instanceof String)) {
            throw new ApiException(label + "必须为文本");
        }
        String value = raw == null ? "" : ((String) raw).strip();
        if (required && value.isEmpty()) {
            throw new ApiException(label + "不能为空");
        }
        if (value.length() > maximum) {
            throw new ApiException(label + "不得超过 " + maximum + " 字");
        }
        return value;
    }

    /** 解析正整数编号：接受 JSON 数字或纯数字文本，拒绝 0、负数和布尔值。 */
    public static long id(Object raw, String label) {
        if (raw instanceof Integer || raw instanceof Long || raw instanceof Short) {
            long value = ((Number) raw).longValue();
            if (value > 0 && value <= 999_999_999_999_999_999L) {
                return value;
            }
        } else if (raw instanceof String text && text.matches("[1-9][0-9]{0,17}")) {
            return Long.parseLong(text);
        }
        throw new ApiException(label + "无效");
    }

    public static Integer version(Object raw) {
        if (raw instanceof Integer || raw instanceof Long || raw instanceof Short) {
            long value = ((Number) raw).longValue();
            return value > 0 && value <= Integer.MAX_VALUE ? (int) value : null;
        }
        if (raw instanceof String text && text.matches("[0-9]{1,9}")) {
            return Integer.parseInt(text);
        }
        return null;
    }

    /** 页码与每页数量，每页最多 100 条。 */
    public static Page page(String pageRaw, String sizeRaw) {
        int page = (int) Math.min(id(pageRaw == null ? "1" : pageRaw, "页码"), Integer.MAX_VALUE);
        int size = (int) Math.min(id(sizeRaw == null ? "20" : sizeRaw, "每页数量"), 100);
        return new Page(page, size);
    }

    public record Page(int number, int size) {
        public long offset() {
            return (long) (number - 1) * size;
        }
    }

    public static String optionalText(Map<String, String> query, String key) {
        String value = query.get(key);
        return value == null ? "" : value.trim();
    }
}
