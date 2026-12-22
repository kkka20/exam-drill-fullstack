package com.example.examdrill.common;

import jakarta.servlet.http.HttpServletRequest;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * 把异常统一转换为前端约定的 JSON：成功 {ok:true,...}，失败 {ok:false,msg:"..."}。
 */
@RestControllerAdvice
public class ApiErrorHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiErrorHandler.class);

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<Map<String, Object>> apiError(ApiException error) {
        return body(error.getStatus(), error.getMessage());
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, Object>> integrityError(DataIntegrityViolationException error) {
        log.warn("数据库约束冲突：{}", error.getMostSpecificCause().getMessage());
        return body(409, "数据存在关联或唯一值冲突，请刷新后重试");
    }

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<Map<String, Object>> databaseError(DataAccessException error) {
        log.error("数据库操作失败", error);
        return body(503, "数据库暂不可用，请确认 MySQL 服务和连接配置");
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, Object>> unreadableBody(HttpMessageNotReadableException error) {
        return body(400, "请提交 JSON 对象");
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<Map<String, Object>> unsupportedMethod(HttpRequestMethodNotSupportedException error) {
        return body(405, "请求方法不允许");
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<Map<String, Object>> notFound(NoResourceFoundException error) {
        return body(404, "页面或接口不存在");
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> unknownError(Exception error, HttpServletRequest request) {
        log.error("未处理异常：{} {}", request.getMethod(), request.getRequestURI(), error);
        return body(500, "服务器内部错误，请稍后重试");
    }

    private ResponseEntity<Map<String, Object>> body(int status, String message) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ok", false);
        result.put("msg", message);
        return ResponseEntity.status(HttpStatus.valueOf(status)).body(result);
    }
}
