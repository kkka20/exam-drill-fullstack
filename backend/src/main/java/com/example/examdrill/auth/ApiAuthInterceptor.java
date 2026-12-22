package com.example.examdrill.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * 为每个 /api 请求解析当前用户，并对写操作校验 CSRF 令牌。
 */
@Component
public class ApiAuthInterceptor implements HandlerInterceptor {

    private final SessionService sessions;

    public ApiAuthInterceptor(SessionService sessions) {
        this.sessions = sessions;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        request.setAttribute(SessionService.USER_ATTRIBUTE, sessions.resolve(request));
        if (isMutating(request.getMethod())) {
            sessions.verifyCsrf(request);
        }
        return true;
    }

    private boolean isMutating(String method) {
        return "POST".equals(method) || "PUT".equals(method)
                || "PATCH".equals(method) || "DELETE".equals(method);
    }
}
