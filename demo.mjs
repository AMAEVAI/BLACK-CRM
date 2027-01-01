import { getTemplate } from "./templates.mjs";

// The caller provides a dedicated SQLite connection with no live credentials.
export function seedDemo(database) {
  const db = database();
  const wsId = "demo";
  const run = (text, ...values) =>
    db
      .prepare(text)
      .bind(...values)
      .run();
  const now = Math.floor(Date.now() / 1000),
    date = (days) =>
      new Date((now - days * 86400) * 1000).toISOString().slice(0, 10);
  const tpl = getTemplate("saas", "en");
  run(
    "INSERT INTO workspaces(id,name,slug,currency,template,stages_json,fields_json) VALUES(?,?,?,?,?,?,?)",
    wsId,
    "Demo Workspace",
    "demo",
    "USD",
    "saas",
    JSON.stringify(tpl.stages),
    JSON.stringify(tpl.fields),
  );
  run("INSERT INTO config(workspace_id) VALUES(?)", wsId);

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
  const stageIds = tpl.stages.map((s) => s.id);
  names.forEach((name, i) => {
    const id = "a" + i,
      email = "team@client" + i + ".example",
      health = [92, 38, 72, 95, 84, 55, 89, 82, 74, 99, 66, 93, 97, 80, 87, 83][
        i % 16
      ];
    run(
      "INSERT INTO accounts(id,workspace_id,name,email,health,notes,meta,source,updated) VALUES(?,?,?,?,?,?,?,'Demo',?)",
      id,
      wsId,
      name,
      email,
      health,
      notes[i % 4],
      JSON.stringify({
        plan_interest: ["Starter", "Pro", "Enterprise"][i % 3],
        seats: 5 + (i % 10) * 5,
      }),
      now - i * 600,
    );
    for (let j = 0; j < (i < 6 ? 2 : 1); j++) {
      const person = people[(i + j * 7) % people.length];
      run(
        "INSERT INTO contacts(id,workspace_id,account,name,position,email,phone) VALUES(?,?,?,?,?,?,?)",
        id + "c" + j,
        wsId,
        id,
        person,
        ["Director", "Operations", "Finance", "Procurement"][(i + j) % 4],
        person.split(" ")[0].toLowerCase() + "@client" + i + ".example",
        "+1 202 555 01" + String(i * 2 + j).padStart(2, "0"),
      );
    }
    run(
      "INSERT INTO activity(id,workspace_id,account,kind,body,author,created) VALUES(?,?,?,?,?,?,?)",
      id + "n",
      wsId,
      id,
      "Call",
      notes[i % 4],
      "Mira",
      now - (i + 1) * 3600,
    );
    run(
      "INSERT INTO activity(id,workspace_id,account,kind,body,author,created) VALUES(?,?,?,?,?,?,?)",
      id + "e",
      wsId,
      id,
      "Email",
      "Shared the scope and agreed on a discovery call.",
      "Mira",
      now - (i + 6) * 86400,
    );
    if (i < 15) {
      const stage = stageIds[i % stageIds.length];
      run(
        "INSERT INTO deals(id,workspace_id,account,name,cents,stage,close_day,meta) VALUES(?,?,?,?,?,?,?,?)",
        "d" + i,
        wsId,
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
        date(["won", "lost"].includes(stage) ? i + 1 : -i - 1),
        JSON.stringify({ billing_cycle: i % 2 === 0 ? "Annual" : "Monthly" }),
      );
    }
    if (i < 12) {
      run(
        "INSERT INTO tasks(id,workspace_id,name,status,created) VALUES(?,?,?,?,?)",
        "t" + i,
        wsId,
        jobs[i % 8],
        i > 8 ? "Done" : "Open",
        now - (i + 4) * 86400,
      );
      run(
        "INSERT INTO followups(task,workspace_id,account,due,priority) VALUES(?,?,?,?,?)",
        "t" + i,
        wsId,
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
      "INSERT INTO payments(id,workspace_id,account,cents,currency,day,source,memo) VALUES(?,?,?,?,'USD',?,'Demo',?)",
      "p" + i,
      wsId,
      "a" + ((i * 7) % names.length),
      cents,
      date(i),
      "Invoice BL-" + (2300 - i),
    );
  }
  for (const i of [60, 30, 7, 0]) {
    const stats = db
      .prepare(
        "SELECT sum(cents) totalCents,sum(CASE WHEN day>=? THEN cents ELSE 0 END) last30Cents FROM payments WHERE workspace_id=? AND day<=?",
      )
      .bind(date(i + 29), wsId, date(i))
      .first();
    const totals = db
      .prepare(
        "SELECT count(*) accounts, round(avg(health)) score, count(*) FILTER(WHERE health<60) risk FROM accounts WHERE workspace_id=?",
      )
      .bind(wsId)
      .first();
    run(
      "INSERT INTO reports(id,workspace_id,name,content,created) VALUES(?,?,?,?,?)",
      "r" + i,
      wsId,
      "Portfolio review · " + date(i),
      JSON.stringify({ ...stats, ...totals, openTasks: 9 }),
      now - i * 86400,
    );
  }
  run(
    "INSERT INTO rules(id,workspace_id,name,event,threshold,action,review,active) VALUES('r1',?,'Schedule onboarding','Created',101,'Task',0,1)",
    wsId,
  );
  run(
    "INSERT INTO rules(id,workspace_id,name,event,threshold,action,review,active) VALUES('r2',?,'Contact at-risk customer','Decline',60,'Task',1,1)",
    wsId,
  );
  run(
    "INSERT INTO rules(id,workspace_id,name,event,threshold,action,review,active) VALUES('r3',?,'Capture risk snapshot','Decline',50,'Report',1,0)",
    wsId,
  );
  for (let i = 0; i < 9; i++)
    run(
      "INSERT INTO jobs(id,workspace_id,name,action,status,created) VALUES(?,?,?,?,?,?)",
      "j" + i,
      wsId,
      (i < 2 ? "Contact at-risk customer" : "Schedule onboarding") +
        " · " +
        names[[1, 5, 0, 3, 7, 11, 8, 2, 14][i]],
      "Task",
      i < 2 ? "Pending" : "Done",
      now - 450 - i * 4100,
    );
  run(
    "INSERT INTO chats(id,workspace_id,member,question,answer,created) VALUES('summary',?,'demo-owner','Which accounts need attention?',?,?)",
    wsId,
    names.filter((_, i) => [1, 5].includes(i % 16)).join(", ") +
      " have a health score below 60. Start with the follow-ups in Insights.",
    now - 600,
  );
  return db;
}
