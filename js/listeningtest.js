// Listening test engine. The test itself lives in tests/<name>/ and is
// picked with listeningtest.html?test=<name>; see README.md.

var testName = (location.search.match(/[?&]test=([A-Za-z0-9_-]+)/) || [])[1];
var testDir = 'tests/' + testName + '/';
var testConfig, testSamples, pointColors, numPoints;
var startTime, bufferLoader, source;

window.AudioContext = window.AudioContext || window.webkitAudioContext;
var audiocontext = new AudioContext();

function BufferLoader(context, urlList, callback) {
    this.context = context;
    this.urlList = urlList;
    this.onload = callback;
    this.bufferList = new Array();
    this.loadCount = 0;
}

BufferLoader.prototype.loadBuffer = function(url, index) {
    // Load buffer asynchronously
    var request = new XMLHttpRequest();
    request.open("GET", url, true);
    request.responseType = "arraybuffer";

    var loader = this;

    request.onload = function() {
        // Asynchronously decode the audio file data in request.response
        loader.context.decodeAudioData(
            request.response,
            function(buffer) {
                if (!buffer) {
                    alert('error decoding file data: ' + url);
                    return;
                }
                loader.bufferList[index] = buffer;
                if (++loader.loadCount == loader.urlList.length)
                    loader.onload(loader.bufferList);
            },
            function(error) {
                console.error('decodeAudioData error', url, error);
            }
        );
    }

    request.onerror = function() {
        alert('BufferLoader: XHR error');
    }

    request.send();
}

BufferLoader.prototype.load = function() {
    for (var i = 0; i < this.urlList.length; ++i)
        this.loadBuffer(this.urlList[i], i);
}

function showPage(index) {
    $('.page').hide();
    $('#page' + index).show();
    scroll(0,0);
    return false;
}

function stopTimer(){
    var stopTime = new Date();
    $('#secondsTaken').val((stopTime.getTime() - startTime.getTime()) / 1000);
}

function popUpInstructions() {
    alert(testConfig.reminder.replace('{samples}', testSamples.length));
}

function pointColor(p) {
    return pointColors[p % pointColors.length];
}

// Parse a page of the test without loading anything yet, and make its
// relative links and image paths point into the test directory.
function testFragment(html) {
    var doc = document.implementation.createHTMLDocument('');
    var nodes = $($.parseHTML(html, doc));
    nodes.find('[src], [href]').addBack('[src], [href]').each(function() {
        var attr = this.hasAttribute('src') ? 'src' : 'href';
        var url = this.getAttribute(attr);
        if (!/^([a-z]+:|\/|#)/i.test(url)) {
            this.setAttribute(attr, testDir + url);
        }
    });
    return nodes;
}

function sampleColumn(index, noteId, noteName) {
    var html = '<div class="totalbutton">' +
        '<span class="handle"><div class="buttonidentity"><div class="inner">' +
        '<h6>' + String.fromCharCode(65 + index) + '</h6></div></div></span>';
    for (var p = 0; p < numPoints; p++) {
        html += '<div class="playbutton" data-sample="' + index + '" data-point="' + p + '"' +
            ' style="background-color:' + pointColor(p) + '">' +
            '<div class="inner"><img src="pictures/speaker.svg" width="100%" height="100%"/></div></div>';
    }
    html += '<div class="notebutton" id="' + noteId + '"><div class="inner2">' +
        '<img src="pictures/pencil.svg" width="100%" height="100%"/><div class="inner">' +
        '<textarea ' + (noteName ? 'name="' + noteName + '" ' : '') +
        'id="' + noteId + 'text" cols="20" rows="10" maxlength="300" style="display:none"></textarea>' +
        '</div></div></div></div>';
    return html;
}

// Add the pages of the test to the form, each followed by its button to
// the next page.
function buildPages(pages, contents) {
    var form = $('#listeningtest');
    $.each(pages, function(i, page) {
        var div = $('<div class="page">').attr('id', 'page' + i).toggle(i == 0);
        div.append(testFragment(contents[i]));
        if (page.button) {
            div.append($('<div class="nav">').append(
                $('<button type="button">').text(page.button).click(function() {
                    return showPage(i + 1);
                })));
        }
        form.append(div);
    });
}

// Build the sample columns into #sortable. The li ids are the sample ids,
// which endoftest.php gets back in the ranking and the notes[] field names.
function buildColumns() {
    var i, j, s;
    numPoints = testSamples[0].points.length;

    for (s = 0; s < testSamples.length; s++) {
        if (!/^[A-Za-z0-9_-]+$/.test(testSamples[s].id)) {
            alert('config.json: sample id "' + testSamples[s].id +
                  '" may only contain letters, digits, - and _');
        }
        if (testSamples[s].points.length != numPoints) {
            alert('config.json: ' + testSamples[s].id + ' has ' +
                  testSamples[s].points.length + ' play points, expected ' + numPoints);
        }
    }
    if (!$('#sortable').length) {
        alert('None of the pages of ' + testName + ' has the <ul id="sortable"></ul> for the samples');
    }

    // Show the columns in random order (Fisher-Yates shuffle)
    var order = [];
    for (i = 0; i < testSamples.length; i++) {
        order[i] = i;
    }
    for (i = order.length - 1; i > 0; i--) {
        j = Math.floor(Math.random() * (i + 1));
        s = order[i];
        order[i] = order[j];
        order[j] = s;
    }

    var items = '';
    for (i = 0; i < order.length; i++) {
        s = order[i];
        items += '<li id="' + testSamples[s].id + '">' +
            sampleColumn(s, 'note' + s, 'notes[' + testSamples[s].id + ']') + '</li>';
    }
    $('#sortable').html(items).sortable().disableSelection();
    $('#example_column').html(sampleColumn(0, 'examplenote', null));
    $('.numSamples').text(testSamples.length);
    $('.numBoxes').text(numPoints + 2);
    $('.numPoints').text(numPoints);
}

function buildTest(config) {
    testConfig = config;
    testSamples = config.samples;
    pointColors = config.pointColors;
    document.title = config.title;
    if (config.stylesheet) {
        $('head').append($('<link rel="stylesheet">').attr('href', testDir + config.stylesheet));
    }

    var loads = $.map(config.pages, function(page) {
        return $.ajax({ url: testDir + page.file, dataType: 'text', cache: false });
    });
    Promise.all(loads).then(function(contents) {
        buildPages(config.pages, contents);
        buildColumns();
        startTime = new Date();

        bufferLoader = new BufferLoader(
            audiocontext,
            testSamples.map(function(sample) { return testDir + sample.file; }),
            function() {}
        );
        bufferLoader.load();
    }, function() {
        alert('Could not load the pages of ' + testName);
    });
}

$(function() {
    if (!testName) {
        $('body').text('No test given: open this page as listeningtest.html?test=<test folder name>');
        return;
    }
    $('#testName').val(testName);

    $.ajax({ url: 'testconfig.php', data: { test: testName }, dataType: 'json', cache: false })
        .done(buildTest)
        .fail(function() { alert('Could not load the configuration of ' + testName); });

    $(document).on('mouseenter', 'div.playbutton', function(){
        $(this).css("background-color", "yellow");
        var s = $(this).data('sample');
        source = audiocontext.createBufferSource();
        source.buffer = bufferLoader.bufferList[s];
        source.connect(audiocontext.destination);
        source.start(0, testSamples[s].points[$(this).data('point')]);
    }).on('mouseleave', 'div.playbutton', function(){
        $(this).css("background-color", pointColor($(this).data('point')));
        source.stop();
    });

    $(document).on('mouseenter', 'div.notebutton', function(){
        var sample = $(this).attr('id');
        sample = sample.concat("text");
        document.getElementById(sample).setAttribute("style", "display:block;z-index:1000");
    }).on('mouseleave', 'div.notebutton', function(){
        var sample = $(this).attr('id');
        sample = sample.concat("text");
        document.getElementById(sample).setAttribute("style", "display:none");
    });

    $('#listeningtest').submit(function(event) {
        stopTimer();
        $('#ranking').val($('#sortable').sortable('toArray'));
    });
});
