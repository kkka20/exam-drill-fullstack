package com.example.examdrill.common;

/**
 * 业务异常：统一由 {@link ApiErrorHandler} 转换成 {ok:false,msg:...} 响应。
 */
public class ApiException extends RuntimeException {

    private final int status;

    public ApiException(String message) {
        this(message, 400);
    }

    public ApiException(String message, int status) {
        super(message);
        this.status = status;
    }

    public int getStatus() {
        return status;
    }
}
