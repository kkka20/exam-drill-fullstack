package com.example.examdrill.common;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 统一成功响应结构 {ok:true,...}。
 */
public final class Responses {

    private Responses() {
    }

    public static Map<String, Object> ok() {
        return ok(Map.of());
    }

    public static Map<String, Object> ok(Map<String, Object> data) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ok", true);
        result.putAll(data);
        return result;
    }
}
