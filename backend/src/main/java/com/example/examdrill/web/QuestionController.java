package com.example.examdrill.web;

import com.example.examdrill.auth.SessionService;
import com.example.examdrill.auth.SessionUser;
import com.example.examdrill.common.Req;
import com.example.examdrill.common.Responses;
import com.example.examdrill.service.QuestionService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class QuestionController {

    private final SessionService sessions;
    private final QuestionService questions;

    public QuestionController(SessionService sessions, QuestionService questions) {
        this.sessions = sessions;
        this.questions = questions;
    }

    @GetMapping("/questions")
    public Map<String, Object> list(HttpServletRequest request,
                                    @RequestParam Map<String, String> query) {
        SessionUser user = sessions.require(request);
        return Responses.ok(questions.list(user, query.get("bank_id"), query.get("type"),
                query.get("search"), query.get("scope"), "1".equals(query.get("manage")),
                "1".equals(query.get("practice")), Req.page(query.get("page"), query.get("size"))));
    }

    @GetMapping("/questions/{questionId}")
    public Map<String, Object> detail(HttpServletRequest request, @PathVariable long questionId,
                                      @RequestParam(value = "edit", required = false) String edit) {
        SessionUser user = sessions.require(request);
        return Responses.ok(Map.of("item", questions.detail(questionId, "1".equals(edit), user)));
    }

    @PostMapping("/questions")
    public Map<String, Object> create(HttpServletRequest request,
                                      @RequestBody(required = false) Map<String, Object> body) {
        SessionUser user = sessions.require(request);
        long id = questions.save(Req.body(body), null, user);
        return Responses.ok(Map.of("id", id));
    }

    @PutMapping("/questions/{questionId}")
    public Map<String, Object> edit(HttpServletRequest request, @PathVariable long questionId,
                                    @RequestBody(required = false) Map<String, Object> body) {
        SessionUser user = sessions.require(request);
        questions.save(Req.body(body), questionId, user);
        return Responses.ok();
    }

    @DeleteMapping("/questions/{questionId}")
    public Map<String, Object> delete(HttpServletRequest request, @PathVariable long questionId) {
        SessionUser user = sessions.require(request);
        questions.delete(questionId, user);
        return Responses.ok();
    }

    @PatchMapping("/questions/{questionId}/state")
    public Map<String, Object> state(HttpServletRequest request, @PathVariable long questionId,
                                     @RequestBody(required = false) Map<String, Object> body) {
        SessionUser user = sessions.require(request);
        questions.changeState(questionId, Req.body(body), user);
        return Responses.ok();
    }

    @PostMapping("/questions/{questionId}/answers")
    public Map<String, Object> answer(HttpServletRequest request, @PathVariable long questionId,
                                      @RequestBody(required = false) Map<String, Object> body) {
        SessionUser user = sessions.require(request);
        return Responses.ok(questions.submitAnswer(questionId, Req.body(body), user));
    }
}
