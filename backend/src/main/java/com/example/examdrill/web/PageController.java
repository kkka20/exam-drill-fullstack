package com.example.examdrill.web;

import com.example.examdrill.auth.SessionService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * 单页应用路由：交给 Vue Router，直接刷新 /manage 等地址也能正常打开。
 */
@Controller
public class PageController {

    private final SessionService sessions;

    public PageController(SessionService sessions) {
        this.sessions = sessions;
    }

    @GetMapping({"/", "/login", "/manage", "/editor", "/practice", "/records"})
    public String page(HttpServletRequest request) {
        boolean loginPage = "/login".equals(request.getRequestURI());
        if (!loginPage && sessions.resolve(request) == null) {
            return "redirect:/login";
        }
        return "forward:/index.html";
    }
}
