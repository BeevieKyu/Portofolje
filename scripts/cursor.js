const customCursor = document.querySelector('.custom-cursor');
const currentYear = document.querySelector('#current-year');
const logo = document.querySelector('.logo');
const terminalForm = document.querySelector('#terminal-form');
const terminalHistory = document.querySelector('#terminal-history');
const terminalInput = document.querySelector('#terminal-input');
let logoClicks = 0;

// Visitor counter (Abacus, a free counter service). Each browser is counted once.
const visitCounterUrl = 'https://abacus.jasoncameron.dev';
const visitCounterKey = 'portfolio-terminal-q7x2k/visits';
const visitedFlag = 'portfolio-visited';

function loadVisitCount() {
    let alreadyCounted = false;

    try {
        alreadyCounted = localStorage.getItem(visitedFlag) === 'yes';
    } catch {
        // Storage blocked (private mode etc.): just read the count.
        alreadyCounted = true;
    }

    const action = alreadyCounted ? 'get' : 'hit';

    return fetch(`${visitCounterUrl}/${action}/${visitCounterKey}`)
        .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
        .then((data) => {
            if (!alreadyCounted) {
                localStorage.setItem(visitedFlag, 'yes');
            }
            return data.value;
        });
}

const visitCount = loadVisitCount().catch(() => null);

if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
}

if (logo) {
    logo.addEventListener('click', (event) => {
        event.preventDefault();
        logoClicks += 1;

        if (logoClicks === 5) {
            window.alert('yippi you found the easter egg, now you must hire me.');
            logoClicks = 0;
        }
    });
}

if (terminalForm && terminalHistory && terminalInput) {
    const commands = {
        help: 'commands: whoami, current_focus, skills, work, contact, visits, clear',
        whoami: 'i know who i am, do you know who you are?',
        current_focus: 'working on my bachelor :O',
        skills: 'HTML, CSS, JavaScript, React, Bash, SQL, PHP, Python, Node.js',
        work: 'scroll down, you wont be disappointed',
        contact: 'Marie.a.klausen@gmail.com',
        hire: 'that was a legally binding contract, you have to hire me now',
        hireme: 'that was a legally binding contract, you have to hire me now',
        hiering: 'that was a legally binding contract, you have to hire me now',
        ansett: 'that was a legally binding contract, you have to hire me now',
        hello: 'hello, nice to meet you!'
    };

    terminalForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const command = terminalInput.value.trim().toLowerCase();

        if (!command) {
            return;
        }

        const commandLine = document.createElement('p');
        const commandPrompt = document.createElement('span');
        commandPrompt.className = 'prompt';
        commandPrompt.textContent = '$';
        commandLine.append(commandPrompt, ` ${command}`);
        terminalHistory.append(commandLine);

        if (command === 'clear') {
            terminalHistory.replaceChildren();
        } else if (command === 'visits') {
            const output = document.createElement('p');
            output.className = 'console-output';
            output.textContent = 'counting...';
            terminalHistory.append(output);

            visitCount.then((count) => {
                output.textContent = count === null
                    ? 'the visitor counter is taking a nap, try again later'
                    : `${count} ${count === 1 ? 'person has' : 'people have'} visited this site`;
                terminalHistory.scrollTop = terminalHistory.scrollHeight;
            });
        } else {
            const output = document.createElement('p');
            output.className = 'console-output';
            output.textContent = commands[command] || `command not found: ${command}`;
            terminalHistory.append(output);
        }

        terminalInput.value = '';
        terminalInput.focus();
        terminalHistory.scrollTop = terminalHistory.scrollHeight;
    });
}

if (terminalHistory) {
    let scrollTimer;

    terminalHistory.addEventListener('scroll', () => {
        terminalHistory.classList.add('is-scrolling');
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => {
            terminalHistory.classList.remove('is-scrolling');
        }, 800);
    }, { passive: true });
}

if (customCursor && window.matchMedia('(pointer: fine)').matches) {
    document.addEventListener('pointermove', (event) => {
        customCursor.style.setProperty('--x', `${event.clientX}px`);
        customCursor.style.setProperty('--y', `${event.clientY}px`);
    });

    document.addEventListener('pointerdown', () => {
        customCursor.classList.add('is-clicking');
    });

    document.addEventListener('pointerup', () => {
        customCursor.classList.remove('is-clicking');
    });
}