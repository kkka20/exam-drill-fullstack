package com.example.examdrill.common;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;

/**
 * 题目答案、题目快照等 JSON 字段的读写。
 */
public final class JsonSupport {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private JsonSupport() {
    }

    public static String stringify(Object value) {
        try {
            return MAPPER.writeValueAsString(value);
        } catch (JsonProcessingException error) {
            throw new IllegalStateException("JSON 序列化失败", error);
        }
    }

    public static Object parse(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return MAPPER.readValue(raw, Object.class);
        } catch (JsonProcessingException error) {
            throw new IllegalStateException("JSON 解析失败", error);
        }
    }

    /** 把 JSON 数组读成字符串列表；非数组返回空列表。 */
    public static List<String> stringList(String raw) {
        Object value = parse(raw);
        if (!(value instanceof List<?> items)) {
            return List.of();
        }
        return items.stream().map(String::valueOf).toList();
    }
}
