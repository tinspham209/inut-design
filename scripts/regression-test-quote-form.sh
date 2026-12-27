#!/bin/bash
set -euo pipefail

# Inut Design - Quote Request Form Regression Test
# Default: read-only self-service assertions, never submit.
# Usage: ./scripts/regression-test-quote-form.sh [URL] [--self-service-only]
# Explicit write mode (isolated test Sanity dataset and mocked notifications only):
# INUT_QUOTE_TEST_BACKEND=isolated ./scripts/regression-test-quote-form.sh http://127.0.0.1:3123 --allow-test-writes
# The environment variable attests that the operator has configured isolation;
# loopback alone does not prove the backend is isolated.

usage_error() {
    echo "Error: $1" >&2
    echo "Usage: $0 [http(s)://HOST[:PORT]] [--self-service-only|--allow-test-writes]" >&2
    exit 2
}

[[ $# -le 2 ]] || usage_error "Unexpected arguments."
URL=${1-"http://localhost:3000"}
MODE=${2---self-service-only}
[[ "$URL" =~ ^https?://[a-zA-Z0-9.-]+(:[0-9]+)?$ ]] || usage_error "Expected an origin URL without a path."
case "$MODE" in
    --self-service-only) ;;
    --allow-test-writes)
        [[ $# -eq 2 && -n "${1:-}" ]] || usage_error "Write mode requires an explicit origin."
        [[ "$URL" =~ ^http://(localhost|127\.0\.0\.1):[0-9]+$ ]] || usage_error "Write mode requires an explicit loopback HTTP origin and port."
        [[ "${INUT_QUOTE_TEST_BACKEND:-}" == isolated ]] || usage_error "Write mode requires INUT_QUOTE_TEST_BACKEND=isolated and a verified test backend."
        ;;
    *) usage_error "Unknown mode: $MODE" ;;
esac

# Always close the browser on failures after argument validation.
trap 'agent-browser close >/dev/null 2>&1 || true' EXIT

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
TEST_PASS=0
TEST_FAIL=0

echo -e "${BLUE}🚀 Starting Quote Form Regression Test...${NC}"
echo -e "${BLUE}Target URL: $URL${NC}"

# Ensure test-results directory exists
mkdir -p ./test-results

# Helper function to log results
log_result() {
    if [ $1 -eq 0 ]; then
        TEST_PASS=$((TEST_PASS + 1))
        echo -e "${GREEN}✅ $2${NC}"
    else
        TEST_FAIL=$((TEST_FAIL + 1))
        echo -e "${RED}❌ $2${NC}"
    fi
}

# Helper function to take screenshot
take_screenshot() {
    local phase_name=$1
    local screenshot_path="./test-results/quote_form_${TIMESTAMP}_${phase_name}.png"
    agent-browser screenshot "$screenshot_path"
    echo -e "📸 Screenshot saved: ${screenshot_path}"
}

# Fill the required fields of the quote form.
# Select the explicit MUI Autocomplete option; do not press Enter in the form.
fill_form() {
    local name=$1
    local phone=$2
    local channel=$3
    agent-browser fill "input[name=customerName]" "$name"
    agent-browser fill "input[name=phone]" "$phone"
    agent-browser fill 'input[role="combobox"]' "Bật lửa custom"
    agent-browser find role option click --name "Bật lửa custom theo yêu cầu"
    agent-browser find role radio click --name "$channel"
    agent-browser find role radio click --name "Đã có thiết kế"
    agent-browser find role checkbox click --name "Tôi không thể tự thiết kế, cần INUT hỗ trợ và báo giá."
}

# Read-only self-service checks run by default and before any opted-in writes.
echo -e "\n${BLUE}--- Self-service quote gate (no submissions) ---${NC}"
agent-browser open "$URL/contact/form?from=lighters-customize"
agent-browser wait 'a[href="/builder/lighters"]'
assert_browser() {
    local result
    result=$(agent-browser eval "$1")
    if [[ "$result" == "true" ]]; then
        log_result 0 "$2"
    else
        log_result 1 "$2"
        return 1
    fi
}
assert_browser 'document.querySelector("input[name=quantity]")?.value === "1" && document.querySelector("button[type=submit]")?.disabled === true && !!document.querySelector("a[href=\"/builder/lighters\"]")' "Quantity 1: builder offered and submit blocked."
agent-browser find role checkbox click --name "Tôi không thể tự thiết kế, cần INUT hỗ trợ và báo giá."
assert_browser 'document.querySelector("input[name=quantity]")?.value === "1" && document.querySelector("input[type=checkbox]")?.checked === true && document.querySelector("button[type=submit]")?.disabled === false' "Explicit manual help enables submit."
agent-browser fill "input[name=quantity]" "9"
assert_browser 'document.querySelector("input[name=quantity]")?.value === "9" && document.querySelector("input[type=checkbox]")?.checked === false && document.querySelector("button[type=submit]")?.disabled === true && !!document.querySelector("a[href=\"/builder/lighters\"]")' "Changing quantity to 9 resets confirmation."
agent-browser fill "input[name=quantity]" "10"
assert_browser 'document.querySelector("input[name=quantity]")?.value === "10" && document.querySelector("button[type=submit]")?.disabled === false && ![...document.querySelectorAll("a")].some(a => a.textContent.includes("Tự thiết kế & đặt hàng"))' "Quantity 10: original form flow."
agent-browser fill "input[name=quantity]" "1"
assert_browser 'document.querySelector("input[name=quantity]")?.value === "1" && document.querySelector("input[type=checkbox]")?.checked === false && document.querySelector("button[type=submit]")?.disabled === true && !!document.querySelector("a[href=\"/builder/lighters\"]")' "Returning below 10 requires fresh confirmation."
agent-browser find role link click --name "Tự thiết kế & đặt hàng"
agent-browser wait --url "**/builder/lighters*"
assert_browser '["/builder/lighters", "/builder/lighters/"].includes(location.pathname)' "Builder CTA opens the existing builder route."
agent-browser open "$URL/contact/form?from=sticker"
agent-browser wait --text "Đăng ký nhận báo giá"
agent-browser wait --fn 'document.querySelector("input[role=combobox]")?.value === "Sticker"' --timeout 15000
assert_browser 'document.querySelector("input[role=combobox]")?.value === "Sticker" && document.querySelector("input[name=quantity]")?.value === "" && document.querySelector("button[type=submit]")?.disabled === false && ![...document.querySelectorAll("a")].some(a => a.textContent.includes("Tự thiết kế & đặt hàng"))' "Sticker starts with no inferred quantity; no lighter guard."
agent-browser find role button click --name "50"
assert_browser 'document.querySelector("input[name=quantity]")?.value === "50"' "Quantity chip sets the actual quantity."
agent-browser fill "input[name=quantity]" "37"
assert_browser 'document.querySelector("input[name=quantity]")?.value === "37"' "Custom quantity remains editable."
agent-browser fill 'input[role="combobox"]' "Móc khóa mica"
agent-browser find role option click --name "Móc khóa mica"
assert_browser 'document.querySelector("input[name=quantity]")?.value === "37" && document.querySelector("input[name=receiveQuoteChannel][value=zalo]")?.checked === true' "Changing product preserves explicit quantity and Zalo defaults."
assert_browser 'document.querySelector("input[name=designStatus][value=have-design]")?.checked && document.querySelectorAll("input[name=receiveQuoteChannel]").length === 2 && document.querySelector("input[name=companyBrand]") && document.querySelector("textarea[name=notes]")?.offsetParent !== null' "Default design and channel, visible optional fields."
agent-browser fill "input[name=companyBrand]" "Fixture brand"
agent-browser fill "textarea[name=notes]" "Fixture notes"
agent-browser find role radio click --name "Cần hỗ trợ thiết kế"
assert_browser 'document.querySelector("input[name=companyBrand]")?.value === "Fixture brand" && document.querySelector("textarea[name=notes]")?.value === "Fixture notes"' "Optional values survive design changes."
agent-browser find role checkbox click --name "Tôi cần gấp (chọn ngày cần)"
assert_browser '!!document.querySelector("input[name=urgentDate]")' "Urgent toggle reveals date."
agent-browser find role checkbox click --name "Tôi cần gấp (chọn ngày cần)"
assert_browser '!document.querySelector("input[name=urgentDate]")' "Turning urgency off hides date."
if [[ "$MODE" == "--self-service-only" ]]; then
    echo "Read-only checks passed; no quote submission attempted."
    exit 0
fi

# Before submitting, verify that the browser has not redirected away from the
# explicitly opted-in test origin. URL is restricted to a safe origin above.
assert_test_target() {
    [[ $TEST_FAIL -eq 0 ]] || { echo "Previous regression assertion failed; aborting before any further submissions." >&2; return 1; }
    assert_browser "location.origin === new URL('$URL').origin && ['/contact/form', '/contact/form/'].includes(location.pathname)" "Browser is on the isolated quote form origin."
}

open_test_form() {
    agent-browser open "$URL/contact/form"
    agent-browser wait --text "Đăng ký nhận báo giá"
    agent-browser wait 700
    assert_test_target
}

echo -e "\n${BLUE}--- Phase 1: Open Quote Form ---${NC}"
open_test_form
SNAPSHOT=$(agent-browser snapshot -i)
if [[ "$SNAPSHOT" == *"Đăng ký nhận báo giá"* ]]; then
    log_result 0 "Quote form loaded."
else
    log_result 1 "Quote form did not load."
fi
take_screenshot "phase1_open"

echo -e "\n${BLUE}--- Phase 2: Invalid phone is blocked inline (AC1) ---${NC}"
fill_form "Test Khách Hàng" "08683612311" "phone"
assert_test_target
agent-browser click "button[type=submit]"
sleep 3
SNAPSHOT=$(agent-browser snapshot -i)
if [[ "$SNAPSHOT" == *"Số điện thoại không hợp lệ"* ]]; then
    log_result 0 "Invalid phone blocked with inline Vietnamese error."
else
    log_result 1 "Invalid phone was NOT blocked with inline error."
fi
if [[ "$SNAPSHOT" == *"Gửi yêu cầu báo giá thành công"* ]]; then
    log_result 1 "Invalid phone still showed success toast (submit happened)."
else
    log_result 0 "No success toast after invalid phone."
fi
take_screenshot "phase2_invalid_blocked"

echo -e "\n${BLUE}--- Phase 3: Valid phone (non-zalo) submits (AC2) ---${NC}"
agent-browser fill "input[name=phone]" "0912345678"
assert_test_target
agent-browser click "button[type=submit]"
agent-browser wait --text "Cảm ơn bạn đã gửi yêu cầu báo giá"
SNAPSHOT=$(agent-browser snapshot -i)
if [[ "$SNAPSHOT" == *"Gửi yêu cầu báo giá thành công"* ]] || [[ "$SNAPSHOT" == *"Cảm ơn bạn đã gửi yêu cầu báo giá"* ]]; then
    log_result 0 "Valid phone submitted with success toast."
else
    log_result 1 "Valid phone did NOT submit successfully."
fi
take_screenshot "phase3_valid_submit"

echo -e "\n${BLUE}--- Phase 4: Zalo channel shows confirmation dialog; Cancel aborts (AC6) ---${NC}"
open_test_form
fill_form "Test Khách Hàng" "0912345678" "Zalo"
assert_test_target
agent-browser click "button[type=submit]"
sleep 3
SNAPSHOT=$(agent-browser snapshot -i)
if [[ "$SNAPSHOT" == *"Xác nhận gửi qua Zalo"* ]]; then
    log_result 0 "Zalo confirmation dialog appeared."
else
    log_result 1 "Zalo confirmation dialog did NOT appear."
fi
if [[ "$SNAPSHOT" == *"Số điện thoại của bạn"* ]]; then
    log_result 0 "Dialog restates the phone number."
else
    log_result 1 "Dialog does not restate the phone number."
fi
take_screenshot "phase4_dialog"

# Cancel should abort without submitting
agent-browser find role button click --name "Hủy"
sleep 2
SNAPSHOT=$(agent-browser snapshot -i)
if [[ "$SNAPSHOT" == *"Gửi yêu cầu báo giá thành công"* ]] || [[ "$SNAPSHOT" == *"Cảm ơn bạn đã gửi yêu cầu báo giá"* ]]; then
    log_result 1 "Cancel still submitted the form."
else
    log_result 0 "Cancel aborted without submitting."
fi
take_screenshot "phase4_cancel"

echo -e "\n${BLUE}--- Phase 5: Zalo dialog Confirm submits (AC7) ---${NC}"
assert_test_target
agent-browser click "button[type=submit]"
sleep 3
assert_test_target
agent-browser find role button click --name "Xác nhận gửi"
agent-browser wait --text "Cảm ơn bạn đã gửi yêu cầu báo giá"
SNAPSHOT=$(agent-browser snapshot -i)
if [[ "$SNAPSHOT" == *"Gửi yêu cầu báo giá thành công"* ]] || [[ "$SNAPSHOT" == *"Cảm ơn bạn đã gửi yêu cầu báo giá"* ]]; then
    log_result 0 "Confirm submitted the form successfully."
else
    log_result 1 "Confirm did NOT submit the form."
fi
take_screenshot "phase5_confirm"

echo -e "\n${BLUE}--- Phase 6: +84 formatted phone normalizes and submits (AC4) ---${NC}"
open_test_form
fill_form "Test Khách Hàng" "+84 912 345 678" "phone"
assert_test_target
agent-browser click "button[type=submit]"
agent-browser wait --text "Cảm ơn bạn đã gửi yêu cầu báo giá"
SNAPSHOT=$(agent-browser snapshot -i)
if [[ "$SNAPSHOT" == *"Gửi yêu cầu báo giá thành công"* ]] || [[ "$SNAPSHOT" == *"Cảm ơn bạn đã gửi yêu cầu báo giá"* ]]; then
    log_result 0 "+84 formatted phone submitted successfully (normalized to 0)."
else
    log_result 1 "+84 formatted phone did NOT submit successfully."
fi
take_screenshot "phase6_normalize"

echo -e "\n${BLUE}--- Phase 7: No advisory Zalo hint when format invalid (AC5) ---${NC}"
open_test_form
fill_form "Test Khách Hàng" "9999" "phone"
assert_test_target
agent-browser click "button[type=submit]"
sleep 2
SNAPSHOT=$(agent-browser snapshot -i)
if [[ "$SNAPSHOT" == *"Số điện thoại không hợp lệ"* ]] && [[ "$SNAPSHOT" != *"chưa đăng ký Zalo"* ]]; then
    log_result 0 "Invalid phone shows format error only, no advisory hint."
else
    log_result 1 "Invalid phone hint precedence not verified."
fi
take_screenshot "phase7_no_hint"

echo -e "\n${BLUE}--- Quote Form Regression Summary ---${NC}"
echo -e "${GREEN}✅ Passed: $TEST_PASS${NC}  ${RED}❌ Failed: $TEST_FAIL${NC}"
if [ $TEST_FAIL -gt 0 ]; then
    exit 1
fi
exit 0
