const createButton = document.getElementById("create");
const costChoice = document.getElementById("cost");
const languageChoice = document.getElementById("language");
const worksheet = document.getElementById("worksheet");
const costQuestion = document.getElementById("cost-question");
const languageQuestion = document.getElementById("language-question");
const message = document.getElementById("message");

const officeName = document.getElementById("office-name");
const examFee = document.getElementById("exam-fee");
const xrayStatus = document.getElementById("xray-status");
const xrayFeeRow = document.getElementById("xray-fee-row");
const xrayFee = document.getElementById("xray-fee");
const visitTotal = document.getElementById("visit-total");
const interpreterAnswer = document.getElementById("interpreter-answer");
const officeMessage = document.getElementById("office-message");
const addOfficeButton = document.getElementById("add-office");

const offices = new Map();
const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD"
});

// Show the questions the user selected.
createButton.addEventListener("click", function () {
  const hasSelection = costChoice.checked || languageChoice.checked;

  worksheet.hidden = !hasSelection;
  costQuestion.hidden = !costChoice.checked;
  languageQuestion.hidden = !languageChoice.checked;

  message.textContent = hasSelection
    ? ""
    : "Choose at least one topic to create your worksheet.";
});

// Calculate the estimated cost of the exam and X-rays.
function updateTotal() {
  const hasExtraFee = xrayStatus.value === "extra";
  xrayFeeRow.hidden = !hasExtraFee;

  if (!examFee.validity.valid) {
    visitTotal.textContent = "Enter a valid price, such as 75 or 75.50.";
  } else if (examFee.value === "") {
    visitTotal.textContent = "Enter the first-visit price.";
  } else if (xrayStatus.value === "unknown") {
    visitTotal.textContent =
      dollars.format(examFee.valueAsNumber) +
      " quoted. Ask whether X-rays are included.";
  } else if (hasExtraFee && !xrayFee.validity.valid) {
    visitTotal.textContent = "Enter a valid X-ray fee, such as 60 or 60.50.";
  } else if (hasExtraFee && xrayFee.value === "") {
    visitTotal.textContent =
      dollars.format(examFee.valueAsNumber) + " + X-ray fee to confirm.";
  } else {
    const extra = hasExtraFee ? xrayFee.valueAsNumber : 0;
    visitTotal.textContent = dollars.format(examFee.valueAsNumber + extra);
  }
}

examFee.addEventListener("input", updateTotal);
xrayStatus.addEventListener("change", updateTotal);
xrayFee.addEventListener("input", updateTotal);
updateTotal();

// Turn one office's answers into a FHIR QuestionnaireResponse.
function buildCallResponse(name, askedCost, askedLanguage) {
  const items = [];

  function addAnswer(linkId, question, answer) {
    items.push({
      linkId: linkId,
      text: question,
      answer: [answer]
    });
  }

  addAnswer("office-name", "Which dental office did you call?", {
    valueString: name
  });

  if (askedCost) {
    if (examFee.value !== "") {
      addAnswer("exam-fee", "What is the first-visit price in USD?", {
        valueDecimal: examFee.valueAsNumber
      });
    }

    addAnswer("xray-status", "Does the first-visit price include X-rays?", {
      valueString: xrayStatus.selectedOptions[0].text
    });

    if (xrayStatus.value === "extra" && xrayFee.value !== "") {
      addAnswer("xray-fee", "What is the additional X-ray fee in USD?", {
        valueDecimal: xrayFee.valueAsNumber
      });
    }
  }

  if (askedLanguage && interpreterAnswer.value.trim() !== "") {
    addAnswer("interpreter-answer", "What did the office say about interpreter support?", {
      valueString: interpreterAnswer.value.trim()
    });
  }

  return {
    resourceType: "QuestionnaireResponse",
    status: "in-progress",
    authored: new Date().toISOString(),
    item: items
  };
}

// Display the offices side by side.
function addHeading(row, text, scope) {
  const heading = document.createElement("th");
  heading.scope = scope;
  heading.textContent = text;
  row.appendChild(heading);
}

function drawComparison() {
  const head = document.getElementById("comparison-head");
  const body = document.getElementById("comparison-body");
  head.replaceChildren();
  body.replaceChildren();

  const headerRow = head.insertRow();
  addHeading(headerRow, "What you asked", "col");

  for (const office of offices.values()) {
    addHeading(headerRow, office.name, "col");
  }

  const fields = [
    ["Estimated exam + X-rays", "cost"],
    ["Interpreter support", "interpreter"]
  ];

  for (const [label, field] of fields) {
    const row = body.insertRow();
    addHeading(row, label, "row");

    for (const office of offices.values()) {
      row.insertCell().textContent = office[field];
    }
  }

  document.getElementById("comparison").hidden = false;
}

// Record the current office, then clear the worksheet for the next call.
addOfficeButton.addEventListener("click", function () {
  const name = officeName.value.trim();

  if (name === "") {
    officeMessage.textContent = "Enter the office name first.";
    officeName.focus();
    return;
  }

  const askedCost = !costQuestion.hidden;
  const askedLanguage = !languageQuestion.hidden;

  if (askedCost && !examFee.reportValidity()) return;
  if (askedCost && xrayStatus.value === "extra" && !xrayFee.reportValidity()) return;

  let cost = "Not asked";
  if (askedCost) {
    cost = examFee.value === "" ? "Awaiting price quote" : visitTotal.textContent;
  }

  const office = {
    name: name,
    cost: cost,
    interpreter: askedLanguage
      ? interpreterAnswer.value.trim() || "Awaiting confirmation"
      : "Not asked",
    fhir: buildCallResponse(name, askedCost, askedLanguage)
  };

  offices.set(name.toLowerCase(), office);
  drawComparison();

  document.getElementById("fhir-preview").textContent =
    JSON.stringify(office.fhir, null, 2);

  officeMessage.textContent =
    name + " is in your comparison. You can now enter another office.";

  officeName.value = "";
  examFee.value = "";
  xrayStatus.value = "unknown";
  xrayFee.value = "";
  interpreterAnswer.value = "";
  updateTotal();
  officeName.focus();
});
