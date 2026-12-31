// The caller provides a dedicated SQLite connection with no live credentials.
export function seedDemo(database) {
  const db = database();
  const run = (text, ...values) =>
    db
      .prepare(text)
      .bind(...values)
      .run();
  const now = Math.floor(Date.now() / 1000),
    date = (days) =>
      new Date((now - days * 86400) * 1000).toISOString().slice(0, 10);
  const names = [
    "Aster Works",
    "Copper Lane",
    "Meridian Studio",
    "Vela Labs",
    "Orbit Supply",
    "Solstice Health",
    "Atlas Freight",
    "Flint & Field",
    "Tideway",
    "Fern Robotics",
    "Luma North",
    "Cobalt House",
    "Sterling Retail",
    "Cedar Data",
    "Arcadia Press",
    "Vale Bio",
    "Portico Foods",
    "District One",
    "Onyx Motion",
    "Arden Design",
    "Willow Transit",
    "Beacon Systems",
    "Calico Media",
    "Nimbus Cloud",
    "Sable Digital",
    "Apex Maritime",
    "Briar Textiles",
    "Loop Finance",
    "Prairie Analytics",
    "Glacier Energy",
    "Moss Interiors",
    "Oakline",
  ];
  const people = [
    "Nora Reyes",
    "Ken Park",
    "Aria Clarke",
    "Sam Bello",
    "Max Foster",
    "Sara Ives",
    "Ben Li",
    "Amir Evans",
    "Kai Flores",
    "Maya Cohen",
    "Dylan Fox",
    "Kira Santos",
    "Noah Wells",
    "Laura Bell",
    "Kit Morris",
    "Zoe West",
  ];
  const jobs = [
    "Send revised proposal",
    "Confirm renewal terms",
    "Review security requirements",
    "Book onboarding session",
    "Share pricing options",
    "Confirm implementation date",
    "Follow up on pilot",
    "Send procurement checklist",
  ];
  const notes = [
    "Requested annual invoicing. Include the service agreement in the proposal.",
    "The renewal depends on approval from finance. Follow up this week.",
    "Technical lead requested an access review before rollout.",
    "Pilot completed. The team is planning its first training session.",
  ];
  names.forEach((name, i) => {
    const id = "a" + i,
      email = "team@client" + i + ".example",
      health = [92, 38, 72, 95, 84, 55, 89, 82, 74, 99, 66, 93, 97, 80, 87, 83][
        i % 16
      ];
    run(
      "INSERT INTO accounts(id,name,email,health,notes,source,updated) VALUES(?,?,?,?,?,'Demo',?)",
      id,
      name,
      email,
      health,
      notes[i % 4],
      now - i * 600,
    );
    for (let j = 0; j < (i < 6 ? 2 : 1); j++) {
      const person = people[(i + j * 7) % people.length];
      run(
        "INSERT INTO contacts VALUES(?,?,?,?,?,?)",
        id + "c" + j,
        id,
        person,
        ["Director", "Operations", "Finance", "Procurement"][(i + j) % 4],
        person.split(" ")[0].toLowerCase() + "@client" + i + ".example",
        "+1 202 555 01" + String(i * 2 + j).padStart(2, "0"),
      );
    }
    run(
      "INSERT INTO activity VALUES(?,?,?,?,?,?)",
      id + "n",
      id,
      "Call",
      notes[i % 4],
      "Mira",
      now - (i + 1) * 3600,
    );
    run(
      "INSERT INTO activity VALUES(?,?,?,?,?,?)",
      id + "e",
      id,
      "Email",
      "Shared the scope and agreed on a discovery call.",
      "Mira",
      now - (i + 6) * 86400,
    );
    if (i < 15) {
      const stage = ["Proposal", "Qualified", "Lead", "Won", "Lost"][i % 5];
      run(
        "INSERT INTO deals(id,account,name,cents,stage,close_day) VALUES(?,?,?,?,?,?)",
        "d" + i,
        id,
        [
          "Annual renewal",
          "Enterprise rollout",
          "Discovery pilot",
          "Additional seats",
          "Regional launch",
          "Support plan",
          "Team expansion",
        ][i % 7],
        (3500 + i * 950) * 100,
        stage,
        date(["Won", "Lost"].includes(stage) ? i + 1 : -i - 1),
      );
    }
    if (i < 12) {
      run(
        "INSERT INTO tasks VALUES(?,?,?,?)",
        "t" + i,
        jobs[i % 8],
        i > 8 ? "Done" : "Open",
        now - (i + 4) * 86400,
      );
      run(
        "INSERT INTO followups VALUES(?,?,?,?)",
        "t" + i,
        id,
        date(2 - i),
        i < 3 ? "High" : "Normal",
      );
    }
  });
  for (let i = 0; i < 90; i++) {
    const cents =
      100 *
      (1600 +
        ((i * 631 + 4127) % 5700) +
        Math.round((90 - i) * 44) +
        (i % 13 === 4 ? 8100 : 0));
    run(
      "INSERT INTO payments VALUES(?,?,?,?,'Demo',?)",
      "p" + i,
      "a" + ((i * 7) % names.length),
      cents,
      date(i),
      "Invoice BL-" + (2300 - i),
    );
  }
  for (const i of [60, 30, 7, 0]) {
    const stats = db
      .prepare(
        "SELECT sum(cents) totalCents,sum(CASE WHEN day>=? THEN cents ELSE 0 END) last30Cents FROM payments WHERE day<=?",
      )
      .bind(date(i + 29), date(i))
      .first();
    const totals = db
      .prepare(
        "SELECT count(*) accounts, round(avg(health)) score, count(*) FILTER(WHERE health<60) risk FROM accounts",
      )
      .bind()
      .first();
    run(
      "INSERT INTO reports VALUES(?,?,?,?)",
      "r" + i,
      "Portfolio review · " + date(i),
      JSON.stringify({ ...stats, ...totals, openTasks: 9 }),
      now - i * 86400,
    );
  }
  run(
    "INSERT INTO rules VALUES('r1','Schedule onboarding','Created',101,'Task',0,1)",
  );
  run(
    "INSERT INTO rules VALUES('r2','Contact at-risk customer','Decline',60,'Task',1,1)",
  );
  run(
    "INSERT INTO rules VALUES('r3','Capture risk snapshot','Decline',50,'Report',1,0)",
  );
  for (let i = 0; i < 9; i++)
    run(
      "INSERT INTO jobs(id,name,action,status,created) VALUES(?,?,?,?,?)",
      "j" + i,
      (i < 2 ? "Contact at-risk customer" : "Schedule onboarding") +
        " · " +
        names[[1, 5, 0, 3, 7, 11, 8, 2, 14][i]],
      "Task",
      i < 2 ? "Pending" : "Done",
      now - 450 - i * 4100,
    );
  run(
    "INSERT INTO chats VALUES('summary','owner','Which accounts need attention?',?,?)",
    names.filter((_, i) => [1, 5].includes(i % 16)).join(", ") +
      " have a health score below 60. Start with the follow-ups in Insights.",
    now - 600,
  );
  return db;
}
