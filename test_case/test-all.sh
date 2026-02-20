#!/bin/bash
echo "COMPREHENSIVE JOKE APPLICATION TEST SUITE"
echo "============================================"
echo ""

# Wait for services
echo "Waiting for services to start (15 seconds)..."
sleep 15

# Function to test endpoint
test_endpoint() {
    local name="$1"
    local method="$2"
    local url="$3"
    local data="$4"
    local expected_code="$5"
    
    echo ""
    echo "Testing: $name"
    echo "URL: $url"
    
    # Store response in a variable
    if [ "$method" = "POST" ]; then
        response=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X POST "$url" -H "Content-Type: application/json" -d "$data" 2>/dev/null)
    else
        response=$(curl -s -w "\nHTTP_STATUS:%{http_code}" "$url" 2>/dev/null)
    fi
    
    http_status=$(echo "$response" | grep HTTP_STATUS | cut -d: -f2)
    body=$(echo "$response" | sed '/HTTP_STATUS/d')
    
    if [ "$http_status" = "$expected_code" ]; then
        echo "PASS: Expected $expected_code, Got $http_status"
        if [ ! -z "$body" ]; then
            echo "Response: $body"
        fi
        return 0
    else
        echo "FAIL: Expected $expected_code, Got $http_status"
        echo "Response: $body"
        return 1
    fi
}

# Function to check if service is up
check_service() {
    local url="$1"
    local service_name="$2"
    
    echo "Checking $service_name..."
    for i in {1..30}; do
        if curl -s "$url" > /dev/null; then
            echo "$service_name is up"
            return 0
        fi
        sleep 2
    done
    echo "$service_name failed to start"
    return 1
}

echo "TEST 1: SERVICE HEALTH CHECKS"
echo "-----------------------------"
check_service "http://localhost:3001/health" "Joke Service"
check_service "http://localhost:3201/health" "Submit Service"
check_service "http://localhost:3301/health" "ETL Service"

echo ""
echo "TEST 2: DATABASE CONNECTION (VIA JOKE SERVICE)"
echo "----------------------------------------------"
test_endpoint "Joke Service Health" "GET" "http://localhost:3001/health" "" "200"

echo ""
echo "TEST 3: INITIAL DATA VERIFICATION"
echo "---------------------------------"
test_endpoint "Get All Joke Types" "GET" "http://localhost:3001/types" "" "200"

echo ""
echo "TEST 4: RABBITMQ INTEGRATION - SUBMIT JOKE"
echo "------------------------------------------"
test_endpoint "Submit Joke (Programming)" "POST" "http://localhost:3201/submit" \
    '{"setup": "Why do programmers hate nature?", "punchline": "It has too many bugs!", "type": "programming"}' \
    "202"

echo ""
echo "Waiting 5 seconds for processing..."
sleep 5

echo ""
echo "TEST 5: VERIFY JOKE WAS PROCESSED"
echo "---------------------------------"
test_endpoint "Get Programming Joke" "GET" "http://localhost:3001/joke/programming" "" "200"

echo ""
echo "TEST 6: GET RANDOM JOKES FROM DIFFERENT CATEGORIES"
echo "--------------------------------------------------"
categories=$(curl -s http://localhost:3001/types | grep -o '\[.*\]' | tr -d '[]"' | tr ',' '\n' | head -5)

if [ -z "$categories" ]; then
    echo "No categories found. Trying default categories..."
    categories="programming science food general"
fi

for type in $categories; do
    echo "Getting $type joke..."
    curl -s "http://localhost:3001/joke/$type" | grep -E '"setup"|"error"'
done

echo ""
echo "TEST 7: ERROR CASES"
echo "-------------------"
echo "Testing missing fields..."
curl -s -w " HTTP Status: %{http_code}\n" -X POST http://localhost:3201/submit \
    -H "Content-Type: application/json" \
    -d '{"setup": "Only setup", "punchline": ""}'

echo ""
echo "Testing non-existent joke type..."
curl -s -w " HTTP Status: %{http_code}\n" http://localhost:3001/joke/nonexistenttype

echo ""
echo "TEST 8: RESILIENCE - SUBMIT WITHOUT ETL"
echo "---------------------------------------"
echo "Stopping ETL service..."
docker stop etl-service 2>/dev/null
sleep 3

echo "Submitting joke while ETL is down..."
test_endpoint "Submit During ETL Outage" "POST" "http://localhost:3201/submit" \
    '{"setup": "Why did the ETL stop?", "punchline": "It needed a break!", "type": "resilience"}' \
    "202"

echo ""
echo "RabbitMQ should now have queued messages"
echo "Check: http://localhost:15672 (guest/guest)"

echo ""
echo "Starting ETL service..."
docker start etl-service 2>/dev/null
sleep 10

echo "Verifying joke was processed..."
test_endpoint "Get Resilience Joke" "GET" "http://localhost:3001/joke/resilience" "" "200"

echo ""
echo "TEST 9: SUBMIT SERVICE TYPES CACHE"
echo "----------------------------------"
echo "Getting types from submit service..."
curl -s http://localhost:3201/types

echo ""
echo "TEST 10: BATCH SUBMISSIONS"
echo "--------------------------"
echo "Submitting 3 jokes quickly..."
for i in {1..3}; do
    curl -s -X POST http://localhost:3201/submit \
        -H "Content-Type: application/json" \
        -d "{\"setup\": \"Batch joke $i\", \"punchline\": \"Batch punchline $i!\", \"type\": \"batch\"}" &
done

wait
echo "Waiting 10 seconds for processing..."
sleep 10

echo "Verifying batch jokes..."
curl -s http://localhost:3001/joke/batch

echo ""
echo "========================================="
echo "ALL TESTS COMPLETED!"
echo "========================================="
echo ""
echo "Services Status:"
echo "------------------"
echo "Joke Service:    http://localhost:3001"
echo "Submit Service:  http://localhost:3201"
echo "ETL Service:     http://localhost:3301"
echo "RabbitMQ UI:     http://localhost:15672 (guest/guest)"
echo "MySQL:           localhost:3307 (root/yourstrongpass123)"
echo ""
echo "To check RabbitMQ queue:"
echo "Open browser to http://localhost:15672"
echo "Username: guest, Password: guest"
echo ""
echo "To check database:"
echo "mysql -h 127.0.0.1 -P 3307 -u root -p jokedb"
echo "Password: yourstrongpass123"
echo "Then run: SELECT type, COUNT(*) as count FROM jokes GROUP BY type;"