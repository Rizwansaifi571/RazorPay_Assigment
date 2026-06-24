$BASE = "http://localhost:7002"
$global:PASS = 0
$global:FAIL = 0

function Check-Result($label, $err, $expectedMsg) {
    if ($err -and $err.status -eq "error" -and ($expectedMsg -eq $null -or $err.message -eq $expectedMsg)) {
        Write-Host "PASS [$label]" -ForegroundColor Green; $global:PASS++
    } else {
        $got = if ($err) { $err.message } else { "no error" }
        Write-Host "FAIL [$label] got: $got" -ForegroundColor Red; $global:FAIL++
    }
}

function Invoke-API($method, $path, $body, $session, [ref]$outSession) {
    $uri = "$BASE$path"
    $args = @{ Uri=$uri; Method=$method; ErrorAction="Stop" }
    if ($body) { $args["Body"] = ($body | ConvertTo-Json); $args["ContentType"] = "application/json" }
    if ($session) { $args["WebSession"] = $session }
    if ($outSession) { $args["SessionVariable"] = "sv_out" }
    try {
        $r = Invoke-RestMethod @args
        if ($outSession) { $outSession.Value = $sv_out }
        return @{ ok=$true; data=$r }
    } catch {
        $raw = $_.ErrorDetails.Message
        $parsed = if ($raw) { try { $raw | ConvertFrom-Json } catch { $null } } else { $null }
        if ($outSession) { try { $outSession.Value = $sv_out } catch {} }
        return @{ ok=$false; data=$parsed; raw=$_.Exception.Message }
    }
}

function Login-User($email, $pass, [ref]$sessionOut) {
    $sv = $null
    $r = Invoke-API "POST" "/rest/onboardings/login" @{email=$email;password=$pass} $null ([ref]$sv)
    if ($r.ok) {
        $sessionOut.Value = $sv
        return $r.data.data
    } else {
        Write-Host "Login FAIL [$email]: $($r.data.message)" -ForegroundColor Red
        return $null
    }
}

Write-Host "`n=== SETUP ===" -ForegroundColor Cyan

$cfoSv = $null
$cfoUser = Login-User "cfo@org.com" "CFO#ORG@April2026" ([ref]$cfoSv)
if (!$cfoUser) { Write-Host "CFO Login failed - aborting"; exit 1 }
Write-Host "CFO logged in: $($cfoUser.userId)" -ForegroundColor Green

function Register-User($name, $email, $pass) {
    $r = Invoke-API "POST" "/rest/onboardings/register" @{name=$name;email=$email;password=$pass} $null $null
    if ($r.ok) {
        Write-Host "Registered $name ($($r.data.data.userId))" -ForegroundColor Green
        return $r.data.data.userId
    } elseif ($r.data -and $r.data.message -eq "Email already registered") {
        $sv = $null; $lu = Login-User $email $pass ([ref]$sv)
        if ($lu) { Write-Host "Exists $name ($($lu.userId))" -ForegroundColor Yellow; return $lu.userId }
    } else {
        Write-Host "Register FAIL $name : $($r.data.message)" -ForegroundColor Red
    }
    return $null
}

$aliceId = Register-User "Alice" "alice@org.com" "Pass123"
$bobId   = Register-User "Bob"   "bob@org.com"   "Pass123"
$carolId = Register-User "Carol" "carol@org.com" "Pass123"
if (!$aliceId -or !$bobId -or !$carolId) { Write-Host "Registration failed"; exit 1 }

# Assign roles
$r = Invoke-API "POST" "/rest/roles/assign" @{userId=$bobId;role="RM"} $cfoSv $null
if ($r.ok) { Write-Host "Bob -> RM" -ForegroundColor Green } else { Write-Host "Bob role: $($r.data.message)" -ForegroundColor Yellow }

$r = Invoke-API "POST" "/rest/roles/assign" @{userId=$carolId;role="APE"} $cfoSv $null
if ($r.ok) { Write-Host "Carol -> APE" -ForegroundColor Green } else { Write-Host "Carol role: $($r.data.message)" -ForegroundColor Yellow }

# Assign Alice to Bob
$r = Invoke-API "POST" "/rest/employees/assign" @{empUserId=$aliceId;rmUserId=$bobId} $cfoSv $null
if ($r.ok) { Write-Host "Alice -> Bob" -ForegroundColor Green } else { Write-Host "Assign: $($r.data.message)" -ForegroundColor Yellow }

# Alice creates reimbursement
$aliceSv = $null
Login-User "alice@org.com" "Pass123" ([ref]$aliceSv) | Out-Null
$r = Invoke-API "POST" "/rest/reimbursements" @{title="Team Dinner";description="Q2 event";amount=2500} $aliceSv $null
if ($r.ok) {
    $global:rId = $r.data.data.reimbursementId
    Write-Host "Alice created reimbursement: $($global:rId)" -ForegroundColor Green
} else {
    Write-Host "Create reimbursement FAIL: $($r.data.message)" -ForegroundColor Red; exit 1
}

$bobSv = $null; Login-User "bob@org.com" "Pass123" ([ref]$bobSv) | Out-Null
$carolSv = $null; Login-User "carol@org.com" "Pass123" ([ref]$carolSv) | Out-Null

Write-Host "`n=== HAPPY PATH ===" -ForegroundColor Cyan

# Bob sees Alice reimbursement
$r = Invoke-API "GET" "/rest/reimbursements" $null $bobSv $null
$found = $r.data.data.reimbursements | Where-Object { $_.title -eq "Team Dinner" }
if ($found) { Write-Host "PASS [RM queue contains Alice]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [RM queue missing Alice]" -ForegroundColor Red; $global:FAIL++ }

# Bob approves
$r = Invoke-API "PATCH" "/rest/reimbursements" @{reimbursementId=$global:rId;status="APPROVED"} $bobSv $null
if ($r.ok -and $r.data.data.decision -eq "APPROVED" -and $r.data.data.approverRole -eq "RM") {
    Write-Host "PASS [RM approves]" -ForegroundColor Green; $global:PASS++
} else { Write-Host "FAIL [RM approve]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# Carol sees it
$r = Invoke-API "GET" "/rest/reimbursements" $null $carolSv $null
$found = $r.data.data.reimbursements | Where-Object { $_.title -eq "Team Dinner" }
if ($found) { Write-Host "PASS [APE queue contains RM-approved]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [APE queue missing]" -ForegroundColor Red; $global:FAIL++ }

# Carol approves
$r = Invoke-API "PATCH" "/rest/reimbursements" @{reimbursementId=$global:rId;status="APPROVED"} $carolSv $null
if ($r.ok -and $r.data.data.decision -eq "APPROVED" -and $r.data.data.approverRole -eq "APE") {
    Write-Host "PASS [APE approves]" -ForegroundColor Green; $global:PASS++
} else { Write-Host "FAIL [APE approve]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# CFO sees it
$r = Invoke-API "GET" "/rest/reimbursements" $null $cfoSv $null
$found = $r.data.data.reimbursements | Where-Object { $_.title -eq "Team Dinner" }
if ($found) { Write-Host "PASS [CFO queue contains APE-approved]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [CFO queue missing]" -ForegroundColor Red; $global:FAIL++ }

# CFO approves
$r = Invoke-API "PATCH" "/rest/reimbursements" @{reimbursementId=$global:rId;status="APPROVED"} $cfoSv $null
if ($r.ok -and $r.data.data.decision -eq "APPROVED" -and $r.data.data.approverRole -eq "CFO") {
    Write-Host "PASS [CFO approves]" -ForegroundColor Green; $global:PASS++
} else { Write-Host "FAIL [CFO approve]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# Alice sees APPROVED
$r = Invoke-API "GET" "/rest/reimbursements" $null $aliceSv $null
$item = $r.data.data.reimbursements | Where-Object { $_.title -eq "Team Dinner" }
if ($item -and $item.status -eq "APPROVED") {
    Write-Host "PASS [Alice sees APPROVED]" -ForegroundColor Green; $global:PASS++
} else { Write-Host "FAIL [Alice status: $($item.status)]" -ForegroundColor Red; $global:FAIL++ }

Write-Host "`n=== DENIAL TESTS ===" -ForegroundColor Cyan

# D1: EMP->employees 403
$r = Invoke-API "GET" "/rest/employees" $null $aliceSv $null
if (!$r.ok -and $r.data.message -eq "Forbidden") { Write-Host "PASS [D1 EMP->employees 403]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D1]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D2: EMP->PATCH 403
$r = Invoke-API "PATCH" "/rest/reimbursements" @{reimbursementId=$global:rId;status="APPROVED"} $aliceSv $null
if (!$r.ok -and $r.data.message -eq "Forbidden") { Write-Host "PASS [D2 EMP->PATCH 403]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D2]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# Create fresh reimbursement for further tests
$r2 = Invoke-API "POST" "/rest/reimbursements" @{title="Office Supplies";description="Paper";amount=500} $aliceSv $null
$rId2 = if ($r2.ok) { $r2.data.data.reimbursementId } else { $null }

# D3: APE before RM -> 422
if ($rId2) {
    $r = Invoke-API "PATCH" "/rest/reimbursements" @{reimbursementId=$rId2;status="APPROVED"} $carolSv $null
    if (!$r.ok -and $r.data.message -eq "RM approval required first") { Write-Host "PASS [D3 APE before RM 422]" -ForegroundColor Green; $global:PASS++ }
    else { Write-Host "FAIL [D3]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }
    
    # Bob approves rId2 for D4 test
    Invoke-API "PATCH" "/rest/reimbursements" @{reimbursementId=$rId2;status="APPROVED"} $bobSv $null | Out-Null

    # D4: CFO before APE -> 422
    $r = Invoke-API "PATCH" "/rest/reimbursements" @{reimbursementId=$rId2;status="APPROVED"} $cfoSv $null
    if (!$r.ok -and $r.data.message -eq "APE approval required first") { Write-Host "PASS [D4 CFO before APE 422]" -ForegroundColor Green; $global:PASS++ }
    else { Write-Host "FAIL [D4]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }
}

# D5: RM non-subordinate -> 403 (Dave not assigned to Bob)
$daveSv = $null
$daveId = Register-User "Dave" "dave@org.com" "Pass123"
if ($daveId) {
    Login-User "dave@org.com" "Pass123" ([ref]$daveSv) | Out-Null
    $dr = Invoke-API "POST" "/rest/reimbursements" @{title="Dave Expense";description="test";amount=100} $daveSv $null
    if ($dr.ok) {
        $daveRId = $dr.data.data.reimbursementId
        $r = Invoke-API "PATCH" "/rest/reimbursements" @{reimbursementId=$daveRId;status="APPROVED"} $bobSv $null
        if (!$r.ok -and $r.data.status -eq "error") { Write-Host "PASS [D5 RM non-subordinate 403]" -ForegroundColor Green; $global:PASS++ }
        else { Write-Host "FAIL [D5]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }
    } else { Write-Host "SKIP [D5] Dave cannot create reimbursement" -ForegroundColor Yellow }
} else { Write-Host "SKIP [D5]" -ForegroundColor Yellow }

# D6: Duplicate approval -> 409 (Bob tries to re-approve rId already fully approved)
$r = Invoke-API "PATCH" "/rest/reimbursements" @{reimbursementId=$global:rId;status="APPROVED"} $bobSv $null
if (!$r.ok -and $r.data.status -eq "error") { Write-Host "PASS [D6 duplicate 409]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D6]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D7: Invalid status -> 400
$r = Invoke-API "PATCH" "/rest/reimbursements" @{reimbursementId=$global:rId;status="MAYBE"} $bobSv $null
if (!$r.ok -and $r.data.message -eq "Invalid status value") { Write-Host "PASS [D7 invalid status 400]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D7]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D8: Missing reimbursementId -> 400
$r = Invoke-API "PATCH" "/rest/reimbursements" @{status="APPROVED"} $bobSv $null
if (!$r.ok -and $r.data.message -eq "reimbursementId and status are required") { Write-Host "PASS [D8 missing rId 400]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D8]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D9: Missing status -> 400
$r = Invoke-API "PATCH" "/rest/reimbursements" @{reimbursementId=$global:rId} $bobSv $null
if (!$r.ok -and $r.data.message -eq "reimbursementId and status are required") { Write-Host "PASS [D9 missing status 400]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D9]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D10: Missing title -> 400
$r = Invoke-API "POST" "/rest/reimbursements" @{description="no title";amount=100} $aliceSv $null
if (!$r.ok -and $r.data.message -eq "Title is required") { Write-Host "PASS [D10 missing title 400]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D10]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D11: Amount = 0 -> 400
$r = Invoke-API "POST" "/rest/reimbursements" @{title="Zero";amount=0} $aliceSv $null
if (!$r.ok -and $r.data.message -eq "Amount must be positive") { Write-Host "PASS [D11 amount=0 400]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D11]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D12: Negative amount -> 400
$r = Invoke-API "POST" "/rest/reimbursements" @{title="Neg";amount=-50} $aliceSv $null
if (!$r.ok -and $r.data.message -eq "Amount must be positive") { Write-Host "PASS [D12 negative amount 400]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D12]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D13: Missing login fields -> 400
$r = Invoke-API "POST" "/rest/onboardings/login" @{email="alice@org.com"} $null $null
if (!$r.ok -and $r.data.message -eq "Email and password are required") { Write-Host "PASS [D13 missing login fields 400]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D13]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D14: Missing register fields -> 400
$r = Invoke-API "POST" "/rest/onboardings/register" @{email="noname@org.com"} $null $null
if (!$r.ok -and $r.data.message -eq "Name, email and password are required") { Write-Host "PASS [D14 missing register fields 400]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D14]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D15: Invalid email domain -> 400
$r = Invoke-API "POST" "/rest/onboardings/register" @{name="Hacker";email="hack@gmail.com";password="Pass123"} $null $null
if (!$r.ok -and $r.data.message -eq "Invalid email domain") { Write-Host "PASS [D15 invalid domain 400]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D15]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D16: Invalid JWT -> 401
$fakeSv = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$fakeCookie = New-Object System.Net.Cookie("auth_token", "invalid.jwt.token", "/", "localhost")
$fakeSv.Cookies.Add($fakeCookie)
$r = Invoke-API "GET" "/rest/employees" $null $fakeSv $null
if (!$r.ok -and $r.data.message -eq "Unauthorized") { Write-Host "PASS [D16 invalid JWT 401]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D16]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D17: No cookie -> 401
$emptySv = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$r = Invoke-API "GET" "/rest/employees" $null $emptySv $null
if (!$r.ok -and $r.data.message -eq "Unauthorized") { Write-Host "PASS [D17 no cookie 401]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D17]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D18: Non-EMP target -> 400 (Bob is RM)
$r = Invoke-API "GET" "/rest/reimbursements/$bobId" $null $cfoSv $null
if (!$r.ok -and $r.data.message -eq "Target user is not an EMP") { Write-Host "PASS [D18 non-EMP target 400]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D18]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D19: Non-existent user -> 404
$r = Invoke-API "GET" "/rest/reimbursements/00000000-0000-0000-0000-000000000000" $null $cfoSv $null
if (!$r.ok -and $r.data.message -eq "User not found") { Write-Host "PASS [D19 non-existent 404]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D19]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D20: Self-assignment -> 400
$r = Invoke-API "POST" "/rest/employees/assign" @{empUserId=$aliceId;rmUserId=$aliceId} $cfoSv $null
if (!$r.ok -and $r.data.message -eq "EMP and RM cannot be the same user") { Write-Host "PASS [D20 self-assign 400]" -ForegroundColor Green; $global:PASS++ }
else { Write-Host "FAIL [D20]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }

# D21: Already rejected -> 422
$r3 = Invoke-API "POST" "/rest/reimbursements" @{title="Reject Me";amount=10} $aliceSv $null
if ($r3.ok) {
    $rRejId = $r3.data.data.reimbursementId
    Invoke-API "PATCH" "/rest/reimbursements" @{reimbursementId=$rRejId;status="REJECTED"} $bobSv $null | Out-Null
    $r = Invoke-API "PATCH" "/rest/reimbursements" @{reimbursementId=$rRejId;status="APPROVED"} $carolSv $null
    if (!$r.ok -and $r.data.message -eq "Reimbursement already rejected") { Write-Host "PASS [D21 already rejected 422]" -ForegroundColor Green; $global:PASS++ }
    else { Write-Host "FAIL [D21]: $($r.data.message)" -ForegroundColor Red; $global:FAIL++ }
} else { Write-Host "SKIP [D21] setup failed" -ForegroundColor Yellow }

Write-Host "`n=== FINAL RESULTS ===" -ForegroundColor Cyan
Write-Host "PASS: $($global:PASS)  FAIL: $($global:FAIL)" -ForegroundColor White
if ($global:FAIL -eq 0) { Write-Host "ALL TESTS PASSED" -ForegroundColor Green }
else { Write-Host "$($global:FAIL) TEST(S) FAILED" -ForegroundColor Red }
