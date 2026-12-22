package com.example.examdrill.web;

import com.example.examdrill.auth.SessionService;
import com.example.examdrill.auth.SessionUser;
import com.example.examdrill.auth.UserRepository;
import com.example.examdrill.common.Req;
import com.example.examdrill.common.Responses;
import com.example.examdrill.service.RecordService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class RecordController {

    private final SessionService sessions;
    private final RecordService records;
    private final UserRepository users;

    public RecordController(SessionService sessions, RecordService records, UserRepository users) {
        this.sessions = sessions;
        this.records = records;
        this.users = users;
    }

    @GetMapping("/records")
    public Map<String, Object> list(HttpServletRequest request, @RequestParam Map<String, String> query) {
        SessionUser user = sessions.require(request);
        return Responses.ok(records.records(user, query, Req.page(query.get("page"), query.get("size"))));
    }

    @GetMapping("/stats")
    public Map<String, Object> stats(HttpServletRequest request, @RequestParam Map<String, String> query) {
        SessionUser user = sessions.require(request);
        return Responses.ok(records.stats(user, query));
    }

    @GetMapping("/users")
    public Map<String, Object> users(HttpServletRequest request) {
        sessions.requireAdmin(request);
        return Responses.ok(Map.of("items", users.listAll()));
    }
}
