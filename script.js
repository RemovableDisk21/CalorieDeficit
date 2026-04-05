$(document).ready(function() {
    
    // ==========================================
    // --- PWA SERVICE WORKER REGISTRATION ---
    // ==========================================
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js')
        .then(reg => console.log('Service Worker Registered'))
        .catch(err => console.log('Service Worker Error', err));
    }

    // ==========================================
    // --- API KEY ROTATION ENGINE ---
    // ==========================================
    // ⚠️ PASTE YOUR 10 API KEYS HERE ⚠️
    const API_KEYS = [
        'AIzaSyDL-HKsvbN_Kwbf_SDJw-BYQizq5q3OQuQ',
        'AIzaSyC5YNJWpV8S4uT6wcA-0NCc5SUdHJ7KIvU',
        'AIzaSyAS7cT_D_R5X_IjR5YKfi1BGHbvfdDU7vM',
        'AIzaSyCSzTaN7FycHaTr0HEq65F16a08XO9iuzw',
        'AIzaSyD3CKp23ZMuvOOexaoV-Y7G4I5mVg75Dmk',
        'AIzaSyAyf1alOVhkfSzWWYIV3ImgZj3Ts0RLAsU',
        'AIzaSyAWl1yvRotAHWTVRl6zLwq7t_RpfIXfc80',
        'AIzaSyAuAZX9_FgfNQDQXAA0TcfwbWhezxdJo54',
        'AIzaSyCW0EArKvOMkL9uqe2h82TFJAx3NKxiIkE',
        'AIzaSyCoRC2Gugb4lxkDsOdoQ_s9qXjrOvMAb_0'
    ];
    let currentKeyIndex = 0;

    async function fetchFromGemini(promptText) {
        let attempts = 0;
        let maxAttempts = API_KEYS.length;

        while (attempts < maxAttempts) {
            let keyToUse = API_KEYS[currentKeyIndex];
            try {
                const response = await $.ajax({
                    url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${keyToUse}`,
                    type: 'POST',
                    contentType: 'application/json',
                    data: JSON.stringify({ contents: [{ parts: [{ text: promptText }] }] })
                });
                return response; 
            } catch (error) {
                console.warn(`API Key ${currentKeyIndex + 1} failed. Rotating to next key...`);
                currentKeyIndex++; 
                if (currentKeyIndex >= API_KEYS.length) currentKeyIndex = 0; 
                attempts++;
                
                if (attempts >= maxAttempts) {
                    throw new Error("CRITICAL: All API keys failed or rate limit exceeded on all keys.");
                }
            }
        }
    }

    let reportChartInstance = null;

    // --- HELPER FUNCTIONS ---
    function getTodayDateString() {
        const today = new Date();
        return today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    }

    function calculateAge(dobString) {
        const dob = new Date(dobString);
        const today = new Date();
        let age = today.getFullYear() - dob.getFullYear();
        const m = today.getMonth() - dob.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) { age--; }
        return age;
    }

    loadUserData();

    // ==========================================
    // --- 1. REGISTRATION ---
    // ==========================================
    $('#reg-form').on('submit', function(e) {
        e.preventDefault(); 
        let name = $('#name').val();
        let dob = $('#dob').val();
        let height = $('#height').val();
        let startWt = $('#start-weight').val();
        let tdee = parseInt($('#tdee').val());
        let deficit = parseInt($('#deficit').val());
        let targetCalories = tdee - deficit;

        let xmlString = `<?xml version="1.0" encoding="UTF-8"?>
        <userProfile>
            <name>${name}</name>
            <dob>${dob}</dob>
            <height>${height}</height>
            <startWeight>${startWt}</startWeight>
            <tdee>${tdee}</tdee>
            <deficit>${deficit}</deficit>
            <targetCalories>${targetCalories}</targetCalories>
            <diary></diary> 
            <weighIns></weighIns>
        </userProfile>`;

        localStorage.setItem('myCalorieXMLData', xmlString);
        loadUserData();
    });

    // ==========================================
    // --- 2. MASTER ROUTER & BACK BUTTON ---
    // ==========================================
    history.replaceState({ screen: 'home' }, "", "#home");

    function navigateTo(screenId, pushToHistory = true) {
        if (['home', 'calendar', 'profile'].includes(screenId)) {
            $('.nav-item').removeClass('active');
            $(`.nav-item[data-target="${screenId}"]`).addClass('active');
        }

        $('.middle-panel').hide();
        $('.profile-sub-screen').hide();
        $('#profile-main-menu').hide();

        if (screenId === 'home') {
            $('#content-area').fadeIn();
            loadUserData();
        } else if (screenId === 'calendar') {
            $('#calendar-view').fadeIn();
            renderCalendar();
        } else if (screenId === 'profile') {
            $('#profile-view').show();
            $('#profile-main-menu').fadeIn();
        } else if (screenId.startsWith('profile-')) {
            $('#profile-view').show(); 
            $('#' + screenId).fadeIn(); 
            if (screenId === 'profile-personal') loadPersonalInfo();
            if (screenId === 'profile-weighins') loadWeighIns();
            if (screenId === 'profile-reports') {
                let d = new Date();
                $('#report-month-selector').val(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`);
            }
        }

        if (pushToHistory) history.pushState({ screen: screenId }, "", `#${screenId}`);
    }

    $('.nav-item').on('click', function() { navigateTo($(this).data('target')); });
    $('.profile-nav-btn').on('click', function() { navigateTo($(this).data('target')); });
    $('.back-to-profile').on('click', function() { history.back(); });
    $(window).on('popstate', function(e) {
        if (e.originalEvent.state && e.originalEvent.state.screen) navigateTo(e.originalEvent.state.screen, false);
        else navigateTo('home', false);
    });

    // ==========================================
    // --- 3. HOME SCREEN: BULK FOOD ADD ---
    // ==========================================
    
    function addFoodEntryRow() {
        let rowHtml = `
            <div class="food-entry-row" style="display: flex; gap: 8px; margin-bottom: 12px; align-items: center;">
                <input type="text" class="bulk-name" placeholder="Food Name" style="flex: 2; margin:0;">
                <input type="number" class="bulk-grams" placeholder="Grams" style="flex: 1; margin:0;" min="1">
                <button type="button" class="danger-btn remove-row-btn" style="width: auto; padding: 12px 16px; margin: 0; border-radius: 8px;"><i class="fa-solid fa-xmark"></i></button>
            </div>
        `;
        $('#bulk-food-container').append(rowHtml);
    }

    $('#fab-add').on('click', function() { 
        $('#bulk-food-container').empty(); 
        addFoodEntryRow(); 
        $('#food-modal').css('display', 'flex'); 
    });

    $('#add-entry-row-btn').on('click', function() { addFoodEntryRow(); });
    $(document).on('click', '.remove-row-btn', function() { $(this).closest('.food-entry-row').remove(); });
    $('#close-modal-btn').on('click', function() { $('#food-modal').hide(); });

    // --- BULK API FETCH (Updated for Carbs) ---
    $('#fetch-gemini-btn').on('click', async function() {
        
        let itemsToAnalyze = [];
        $('.food-entry-row').each(function() {
            let n = $(this).find('.bulk-name').val().trim();
            let g = $(this).find('.bulk-grams').val();
            if(n && g) itemsToAnalyze.push({ name: n, grams: g });
        });

        if (itemsToAnalyze.length === 0) return alert("Please enter at least one food item and its weight.");

        let originalText = $(this).html();
        $(this).html('<i class="fa-solid fa-spinner fa-spin"></i> Analyzing...').prop('disabled', true);

        let promptList = itemsToAnalyze.map((item, i) => `${i+1}. ${item.grams} grams of ${item.name}`).join('\n');

        const prompt = `Calculate the precise nutritional value for each of the following items individually:\n${promptList}\n\nReturn ONLY a raw, valid JSON array of objects. Do not include markdown or the word json. Each object must have these exact four properties: "name" (string, format it as "FoodName (Grams g)"), "calories" (number), "protein" (number), and "carbs" (number). Example: [{"name": "Chicken Breast (150g)", "calories": 165, "protein": 31, "carbs": 0}, {"name": "White Rice (100g)", "calories": 130, "protein": 2, "carbs": 28}]`;

        try {
            const response = await fetchFromGemini(prompt);
            let rawText = response.candidates[0].content.parts[0].text;
            let jsonMatch = rawText.match(/\[[\s\S]*\]/);
            if (!jsonMatch) throw new Error("JSON Array not found.");
            
            let dataArray = JSON.parse(jsonMatch[0]);
            
            dataArray.forEach(item => {
                saveFoodToXML(item.name, item.calories, item.protein, item.carbs);
            });
            
            $('#food-modal').hide();
            $(this).html(originalText).prop('disabled', false); 
            loadUserData(); 
            
        } catch (e) { 
            console.error(e);
            alert("Error fetching data. All keys may be exhausted."); 
            $(this).html(originalText).prop('disabled', false); 
        }
    });

    // --- EDIT FOOD LOGIC ---
    $(document).on('click', '.edit-btn', function() {
        let id = $(this).data('id');
        let $xml = $($.parseXML(localStorage.getItem('myCalorieXMLData')));
        let $node = $xml.find(`food[id='${id}']`);
        if ($node.length > 0) {
            let fullName = $node.find('name').text();
            let match = fullName.match(/(.*)\s\((\d+)g\)/);
            $('#edit-food-id').val(id);
            $('#edit-food-name').val(match ? match[1].trim() : fullName);
            $('#edit-food-grams').val(match ? match[2] : "");
            $('#edit-modal').css('display', 'flex');
        }
    });

    // --- EDIT FOOD API (Updated for Carbs) ---
    $('#save-edit-btn').on('click', async function() {
        let id = $('#edit-food-id').val();
        let name = $('#edit-food-name').val();
        let grams = $('#edit-food-grams').val();
        if (!name || !grams) return;

        let origTxt = $(this).html(); 
        $(this).html('<i class="fa-solid fa-spinner fa-spin"></i> Updating...').prop('disabled', true);
        
        const prompt = `Calculate the precise nutritional value for exactly ${grams} grams of ${name}. Return ONLY raw JSON: {"calories": 165, "protein": 31, "carbs": 0}`;

        try {
            const res = await fetchFromGemini(prompt);
            let data = JSON.parse(res.candidates[0].content.parts[0].text.match(/\{[\s\S]*\}/)[0]);
            
            let xmlDoc = $.parseXML(localStorage.getItem('myCalorieXMLData'));
            let $node = $(xmlDoc).find(`food[id='${id}']`);
            $node.find('name').text(`${name} (${grams}g)`);
            $node.find('calories').text(data.calories);
            $node.find('protein').text(data.protein);
            
            // Safety check in case editing an old food that didn't have carbs tag
            if ($node.find('carbs').length === 0) {
                $node.append($("<carbs></carbs>").text(data.carbs));
            } else {
                $node.find('carbs').text(data.carbs);
            }

            localStorage.setItem('myCalorieXMLData', new XMLSerializer().serializeToString(xmlDoc));
            
            $('#edit-modal').hide(); 
            $(this).html(origTxt).prop('disabled', false);
            loadUserData();
        } catch (e) { 
            alert("API Error: Keys exhausted."); 
            $(this).html(origTxt).prop('disabled', false);
        }
    });

    $('#close-edit-btn').on('click', function() { $('#edit-modal').hide(); });

    $(document).on('click', '.delete-btn', function() {
        if(confirm("Delete this entry?")) {
            let id = $(this).data('id');
            let xmlDoc = $.parseXML(localStorage.getItem('myCalorieXMLData'));
            $(xmlDoc).find(`food[id='${id}']`).remove();
            localStorage.setItem('myCalorieXMLData', new XMLSerializer().serializeToString(xmlDoc));
            loadUserData();
        }
    });

    // --- XML SAVER (Updated for Carbs) ---
    function saveFoodToXML(name, cals, pro, carbs) {
        let xmlDoc = $.parseXML(localStorage.getItem('myCalorieXMLData'));
        let $xml = $(xmlDoc);
        let todayStr = getTodayDateString();
        let $today = $xml.find(`day[date='${todayStr}']`);
        
        if ($today.length === 0) {
            $today = $(xmlDoc.createElement("day")).attr("date", todayStr);
            $xml.find('diary').append($today);
        }
        
        let $food = $(xmlDoc.createElement("food")).attr("id", Date.now() + Math.floor(Math.random() * 1000)); 
        
        // Add carbs alongside the others
        $food.append(
            $("<name></name>").text(name), 
            $("<calories></calories>").text(cals), 
            $("<protein></protein>").text(pro),
            $("<carbs></carbs>").text(carbs)
        );
        
        $today.append($food);
        localStorage.setItem('myCalorieXMLData', new XMLSerializer().serializeToString(xmlDoc));
    }

    // --- HOME SCREEN LOAD (Updated for Carbs) ---
    function loadUserData() {
        let saved = localStorage.getItem('myCalorieXMLData');
        if (saved) {
            let $xml = $($.parseXML(saved));
            $('#display-name').text($xml.find('name').first().text()); 
            $('#home-tdee').text($xml.find('tdee').text());
            
            let target = parseInt($xml.find('targetCalories').text());
            $('#home-target').text(target);

            let totalCals = 0; $('#food-list').empty(); 
            let $todayNode = $xml.find(`day[date='${getTodayDateString()}']`);

            if ($todayNode.length > 0) {
                $todayNode.find('food').each(function() {
                    let cals = parseInt($(this).find('calories').text());
                    let pro = $(this).find('protein').text();
                    let carbs = parseInt($(this).find('carbs').text()) || 0; // The || 0 protects old data!
                    
                    totalCals += cals;
                    $('#food-list').append(`<tr>
                        <td>${$(this).find('name').text()}</td>
                        <td>${cals}</td>
                        <td>${pro}</td>
                        <td>${carbs}</td>
                        <td class="action-btns"><button class="icon-btn edit-btn" data-id="${$(this).attr('id')}"><i class="fa-solid fa-pen"></i></button><button class="icon-btn delete-btn" data-id="${$(this).attr('id')}"><i class="fa-solid fa-trash"></i></button></td>
                    </tr>`);
                });
            }
            $('#home-total').text(totalCals).css('color', totalCals > target ? '#dc3545' : ''); 
            $('#registration-page').hide(); $('#main-app').show();
        }
    }

    // ==========================================
    // --- 4. CALENDAR SCREEN ---
    // ==========================================
    let currentMonth = new Date().getMonth();
    let currentYear = new Date().getFullYear();
    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

    function renderCalendar() {
        $('#cal-grid .calendar-cell').remove();
        $('#calendar-month-year').text(`${monthNames[currentMonth]} ${currentYear}`);

        let firstDay = new Date(currentYear, currentMonth, 1).getDay();
        let daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
        let today = new Date();
        
        let $xml = localStorage.getItem('myCalorieXMLData') ? $($.parseXML(localStorage.getItem('myCalorieXMLData'))) : null;

        for (let i = 0; i < firstDay; i++) $('#cal-grid').append('<div class="calendar-cell empty"></div>');

        for (let i = 1; i <= daysInMonth; i++) {
            let dStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
            let cals = 0, hasData = false;

            if ($xml && $xml.find(`day[date='${dStr}']`).length > 0) {
                hasData = true;
                $xml.find(`day[date='${dStr}'] calories`).each(function() { cals += parseInt($(this).text()); });
            }

            let cClass = "calendar-cell";
            if (today.getMonth() === currentMonth && today.getFullYear() === currentYear && i === today.getDate()) cClass += " today";
            if (hasData) cClass += " has-data"; else cClass += " no-data";

            $('#cal-grid').append(`<div class="${cClass}" data-date="${dStr}"><span class="cal-date">${i}</span><span class="cal-cals">${hasData ? cals : '-'}</span></div>`);
        }
    }

    $('#prev-month').on('click', function() { currentMonth--; if(currentMonth<0){currentMonth=11;currentYear--;} renderCalendar(); });
    $('#next-month').on('click', function() { currentMonth++; if(currentMonth>11){currentMonth=0;currentYear++;} renderCalendar(); });
    $('#go-today-btn').on('click', function() { let d=new Date(); currentMonth=d.getMonth(); currentYear=d.getFullYear(); renderCalendar(); });

    // --- HISTORY MODAL (Updated for Carbs) ---
    $(document).on('click', '.calendar-cell.has-data', function() {
        let selDate = $(this).data('date');
        let $xml = $($.parseXML(localStorage.getItem('myCalorieXMLData')));
        
        $('#history-date-title').text(new Date(selDate+"T00:00:00").toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }));
        $('#history-food-list').empty();
        
        let total = 0;
        $xml.find(`day[date='${selDate}'] food`).each(function() {
            let c = parseInt($(this).find('calories').text()); 
            let p = $(this).find('protein').text();
            let carbs = parseInt($(this).find('carbs').text()) || 0; // Safety fallback
            total += c;
            
            $('#history-food-list').append(`<tr>
                <td>${$(this).find('name').text()}</td>
                <td>${c}</td>
                <td>${p}</td>
                <td>${carbs}</td>
            </tr>`);
        });
        $('#history-total-cals').text(total); $('#history-modal').css('display', 'flex');
    });
    $('#close-history-btn').on('click', function() { $('#history-modal').hide(); });

    // ==========================================
    // --- 5. PROFILE SCREEN ---
    // ==========================================

    function loadPersonalInfo() {
        let $xml = $($.parseXML(localStorage.getItem('myCalorieXMLData')));
        $('#prof-name').text($xml.find('name').first().text()); 
        let dob = $xml.find('dob').text();
        $('#prof-dob').text(dob);
        $('#prof-age').text(calculateAge(dob));
        $('#prof-height').text($xml.find('height').text());
        $('#prof-start-wt').text($xml.find('startWeight').text());
        
        let tdee = $xml.find('tdee').text();
        let def = $xml.find('deficit').text();
        $('#update-tdee').val(tdee);
        $('#update-deficit').val(def);
        
        $('#update-tdee, #update-deficit').on('input', function() {
            let t = parseInt($('#update-tdee').val()) || 0;
            let d = parseInt($('#update-deficit').val()) || 0;
            $('#update-target').text(t - d);
        }).trigger('input');
    }

    $('#save-personal-btn').on('click', function() {
        let tdee = parseInt($('#update-tdee').val());
        let def = parseInt($('#update-deficit').val());
        let target = tdee - def;

        let xmlDoc = $.parseXML(localStorage.getItem('myCalorieXMLData'));
        $(xmlDoc).find('tdee').text(tdee);
        $(xmlDoc).find('deficit').text(def);
        $(xmlDoc).find('targetCalories').text(target);
        localStorage.setItem('myCalorieXMLData', new XMLSerializer().serializeToString(xmlDoc));
        
        alert("Goals updated!");
        $('#home-tdee').text(tdee);
        $('#home-target').text(target);
    });

    // --- Weigh-ins Tab ---
    function loadWeighIns() {
        let $xml = $($.parseXML(localStorage.getItem('myCalorieXMLData')));
        $('#weighin-list').empty();
        
        let weighIns = [];
        $xml.find('weighIn').each(function() {
            weighIns.push({ date: $(this).attr('date'), weight: parseFloat($(this).attr('weight')) });
        });
        weighIns.sort((a,b) => new Date(b.date) - new Date(a.date));

        for (let i = 0; i < weighIns.length; i++) {
            let trend = "-";
            if (i < weighIns.length - 1) { 
                let diff = weighIns[i].weight - weighIns[i+1].weight;
                if (diff < 0) trend = `<span style="color: #28a745;"><i class="fa-solid fa-arrow-down"></i> ${Math.abs(diff).toFixed(1)}</span>`;
                else if (diff > 0) trend = `<span style="color: #dc3545;"><i class="fa-solid fa-arrow-up"></i> ${diff.toFixed(1)}</span>`;
            }
            $('#weighin-list').append(`<tr><td>${weighIns[i].date}</td><td>${weighIns[i].weight}</td><td>${trend}</td></tr>`);
        }
    }

    $('#open-weighin-modal').on('click', function() { 
        $('#weighin-date').val(getTodayDateString());
        $('#weighin-modal').css('display', 'flex'); 
    });
    $('#close-weighin-btn').on('click', function() { $('#weighin-modal').hide(); });

    $('#save-weighin-btn').on('click', function() {
        let d = $('#weighin-date').val();
        let w = $('#weighin-weight').val();
        if(!d || !w) return alert("Fill all fields.");

        let xmlDoc = $.parseXML(localStorage.getItem('myCalorieXMLData'));
        let $xml = $(xmlDoc);
        
        $xml.find(`weighIn[date='${d}']`).remove();
        
        let $wNode = $(xmlDoc.createElement("weighIn")).attr({ "date": d, "weight": w });
        $xml.find('weighIns').append($wNode);
        
        localStorage.setItem('myCalorieXMLData', new XMLSerializer().serializeToString(xmlDoc));
        $('#weighin-modal').hide();
        loadWeighIns(); 
    });

    // --- REPORTS API (Uses Rotator) ---
    $('#generate-report-btn').on('click', async function() {
        let yyyy_mm = $('#report-month-selector').val();
        if(!yyyy_mm) return alert("Select a month.");

        let origBtnHtml = $(this).html();
        $(this).html('<i class="fa-solid fa-spinner fa-spin"></i> Generating...').prop('disabled', true);
        
        let targetMonth = yyyy_mm.split('-')[1];
        let targetYear = yyyy_mm.split('-')[0];
        
        let $xml = $($.parseXML(localStorage.getItem('myCalorieXMLData')));
        let dailyTarget = $xml.find('targetCalories').text();
        
        let labels = [];
        let calsData = [];
        let weightData = [];
        let daysInMonth = new Date(targetYear, targetMonth, 0).getDate();
        
        for(let i=1; i<=daysInMonth; i++) {
            let dStr = `${targetYear}-${targetMonth}-${String(i).padStart(2, '0')}`;
            labels.push(i); 
            
            let cals = 0;
            $xml.find(`day[date='${dStr}'] calories`).each(function(){ cals += parseInt($(this).text()); });
            calsData.push(cals);

            let wt = null;
            let $w = $xml.find(`weighIn[date='${dStr}']`);
            if($w.length > 0) wt = parseFloat($w.attr('weight'));
            weightData.push(wt);
        }

        $('#report-content').fadeIn();
        if(reportChartInstance) reportChartInstance.destroy(); 
        
        let ctx = document.getElementById('reportChart').getContext('2d');
        reportChartInstance = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [
                    { label: 'Calories', data: calsData, backgroundColor: '#4dabf7', yAxisID: 'y' },
                    { label: 'Weight (kg)', data: weightData, type: 'line', borderColor: '#ffc107', pointBackgroundColor: '#ffc107', pointRadius: 4, spanGaps: true, yAxisID: 'y1' }
                ]
            },
            options: {
                responsive: true,
                scales: {
                    y: { type: 'linear', display: true, position: 'left', suggestedMax: parseInt(dailyTarget)+500 },
                    y1: { type: 'linear', display: true, position: 'right', grid: { drawOnChartArea: false } }
                }
            }
        });

        $('#ai-report-text').html('<i class="fa-solid fa-spinner fa-spin"></i> Generating AI Analysis...');
        
        let activeCals = calsData.filter(c => c > 0);
        let avgCals = activeCals.length ? (activeCals.reduce((a,b)=>a+b,0) / activeCals.length).toFixed(0) : 0;
        let loggedWeights = weightData.filter(w => w !== null);
        
        let aiPrompt = `I am doing a calorie deficit. My daily target is ${dailyTarget} kcal. In ${yyyy_mm}, I logged food for ${activeCals.length} days with an average intake of ${avgCals} kcal. My weigh-ins for this month were: [${loggedWeights.join(', ')}]. Write a short, encouraging 2-paragraph progress report. Paragraph 1: What went well. Paragraph 2: Specific suggestions for improvement or related fitness advice based strictly on these numbers. Do not use markdown format, just plain text.`;

        try {
            const res = await fetchFromGemini(aiPrompt); 
            let txt = res.candidates[0].content.parts[0].text;
            txt = txt.replace(/\n\n/g, '<br><br>');
            $('#ai-report-text').html(txt);
            $(this).html(origBtnHtml).prop('disabled', false); 
        } catch (e) { 
            $('#ai-report-text').html("API Error: Keys exhausted."); 
            $(this).html(origBtnHtml).prop('disabled', false); 
        }
    });

    // --- Reset Entire App ---
    $('#reset-app-btn').on('click', function() {
        if(confirm("DANGER: Are you sure you want to permanently delete ALL your profile data, foods, and history?")) {
            localStorage.clear();
            location.reload(); 
        }
    });

});