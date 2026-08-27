const CLIENT_ID = "380295124944-m5eqgalkn5qtns4o4lqe963mgkusjv1q.apps.googleusercontent.com";
const FORM_ID = "1Y_i-ErsNeBYAlniHZFUkqr-9aKGw0GE5kC0bZ5pwMnQ";

const SCOPES =
    "https://www.googleapis.com/auth/forms.body.readonly " +
    "https://www.googleapis.com/auth/forms.responses.readonly"
    ;

let accessToken = null;
const tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: SCOPES,
    callback: (tokenResponse) => {

        if (tokenResponse.error) {
            console.error("OAuth error:", tokenResponse);
            return;
        }

        accessToken = tokenResponse.access_token;

        console.log("Successfully signed in!");

        document.getElementById("authorizeButton").textContent = "Connecté.e via Google";
        document.getElementById("refreshButton").disabled = false;

        refresh();
    }
});

async function fetch_answers(token)
{
    const [form, responses] = await Promise.all([
        fetch_form(accessToken),
        fetch_responses(accessToken)
    ]);

    const questionIds = form.items
        .filter(item => item.questionItem)
        .map(item => item.questionItem.question.questionId);

    const answers = responses
        .map(data => questionIds
            .map(id => Object.entries(data.answers)
                        .map(([_, answer]) => answer)
                        .find(answer => answer.questionId == id)
                        .textAnswers.answers[0])
            .map(answer => answer.value));

    return answers;
}

async function fetch_form(token)
{
    const formResponse = await fetch(
        `https://forms.googleapis.com/v1/forms/${FORM_ID}`,
        {
            headers: {
                Authorization: `Bearer ${accessToken}`
            }
        }
    );

    if (!formResponse.ok) {
        throw new Error(
            `Could not load form: ${await formResponse.text()}`
        );
    }

    const form = await formResponse.json();

    console.log("FORM:");
    console.log(form);

    return form;
}

async function fetch_responses(token)
{
    const responsesResponse = await fetch(
        `https://forms.googleapis.com/v1/forms/${FORM_ID}/responses`,
        {
            headers: {
                Authorization: `Bearer ${token}`
            }
        }
    );

    if (!responsesResponse.ok) {
        throw new Error(
            `Could not load responses: ${await responsesResponse.text()}`
        );
    }

    const responseData = await responsesResponse.json();

    console.log("RESPONSES:");
    console.log(responseData);

    const responses = responseData.responses;

    responses.sort((a, b) => 
        new Date(a.createTime) - new Date(b.createTime)
    );

    return responses;
}

function format_results(results, duplicates)
{
    text = `${Object.keys(results).length} personnes ont fait le test.\n`;

    if (duplicates.length) {
        text += `${duplicates.length} ont répondu plusieurs fois:\n  - `;
        text += duplicates.join('\n  - ');
        text += '\nLe dernier résultat est celui conservé.\n';
    }

    text += '\n';

    text += Object.entries(results)
            .map(([person, teams]) => `${person}: ${max_teams(teams).join(' / ')} (${Math.max(...Object.values(teams))})\n`
                                        + Object.entries(teams).map(([team, count]) => `    -${team}: ${count}`).join('\n'))
            .join('\n\n');

    return text;
}

function max_teams(teams)
{
    const maxCount = Math.max(...Object.values(teams));

    const maxTeams = Object.entries(teams)
        .filter(([_, count]) => count === maxCount)
        .map(([team]) => team);

    return maxTeams;
}

function process_one_person_answers(answers, key)
{
    return answers
        .map((answer, i) => key[i][answer])
        .filter(team => team !== undefined)
        .reduce((counts, team) => {
            counts[team] = (counts[team] ?? 0) + 1;
            return counts;
        }, {"acrobate": 0, "clown": 0, "magicien": 0, "jongleur": 0});
}

function swap(json)
{
  var ret = {};
  for(var key in json){
    ret[json[key]] = key;
  }
  return ret;
}

async function refresh()
{
    if (!accessToken) {
        console.error("Not signed in.");
        return;
    }

    try {
        document.getElementById("output").textContent = 'Loading ...';

        const answers = await fetch_answers(accessToken);

        const names = answers.map(a => a[0]);
        const duplicates = names.filter(
            (name, index) => names.indexOf(name) !== index
        );

        const people = Object.fromEntries(answers.reverse().map(([name, ...values]) => [name, values.slice(2)]));

        const results = {};
        const key = keyData.map(question => swap(question));
        for (const name in people) {
            results[name] = process_one_person_answers(people[name], key);
        }

        document.getElementById("output").textContent = format_results(results, duplicates);
    } catch (error) {
        console.error(error);
        document.getElementById("output").textContent = error.message;
    }
}

document.getElementById("authorizeButton")
.addEventListener("click", () => {
    tokenClient.requestAccessToken();
});

document.getElementById("refreshButton")
.addEventListener("click", refresh);
