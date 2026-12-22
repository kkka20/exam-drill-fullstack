package com.example.examdrill.web;

import com.example.examdrill.auth.SessionService;
import com.example.examdrill.auth.SessionUser;
import com.example.examdrill.common.ApiException;
import com.example.examdrill.common.Req;
import com.example.examdrill.common.Responses;
import com.example.examdrill.service.BankService;
import com.example.examdrill.service.QuestionService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class BankController {

    private final SessionService sessions;
    private final BankService banks;
    private final QuestionService questions;

    public BankController(SessionService sessions, BankService banks, QuestionService questions) {
        this.sessions = sessions;
        this.banks = banks;
        this.questions = questions;
    }

    @GetMapping("/banks")
    public Map<String, Object> list(HttpServletRequest request,
                                    @RequestParam(value = "search", required = false) String search,
                                    @RequestParam(value = "manage", required = false) String manage) {
        SessionUser user = sessions.require(request);
        String keyword = search == null ? "" : search.trim();
        if (keyword.length() > 100) {
            throw new ApiException("搜索关键词过长");
        }
        return Responses.ok(Map.of("items", banks.list(user, keyword, "1".equals(manage))));
    }

    @PostMapping("/banks")
    public Map<String, Object> create(HttpServletRequest request,
                                      @RequestBody(required = false) Map<String, Object> body) {
        SessionUser user = sessions.require(request);
        long id = banks.create(user, Req.body(body));
        return Responses.ok(Map.of("id", id));
    }

    @PutMapping("/banks/{bankId}")
    public Map<String, Object> edit(HttpServletRequest request, @PathVariable long bankId,
                                    @RequestBody(required = false) Map<String, Object> body) {
        SessionUser user = sessions.require(request);
        banks.edit(bankId, user, Req.body(body));
        return Responses.ok();
    }

    @DeleteMapping("/banks/{bankId}")
    public Map<String, Object> delete(HttpServletRequest request, @PathVariable long bankId) {
        SessionUser user = sessions.require(request);
        banks.delete(bankId, user);
        return Responses.ok();
    }

    @PostMapping("/banks/{bankId}/import")
    public Map<String, Object> importInto(HttpServletRequest request, @PathVariable long bankId,
                                          @RequestBody(required = false) Map<String, Object> body) {
        SessionUser user = sessions.require(request);
        int[] counts = questions.importInto(bankId, Req.body(body).get("questions"), user);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("added", counts[0]);
        result.put("duplicates", counts[1]);
        return Responses.ok(result);
    }

    @PostMapping("/banks/import")
    public Map<String, Object> importNewBank(HttpServletRequest request,
                                             @RequestBody(required = false) Map<String, Object> body) {
        SessionUser user = sessions.require(request);
        return Responses.ok(questions.importIntoNewPrivateBank(Req.body(body), user));
    }
}
