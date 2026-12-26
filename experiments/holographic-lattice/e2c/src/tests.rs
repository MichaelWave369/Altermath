use super::*;
use serde_json::{json, Value};

const FIXTURE: &[u8] = include_bytes!("../../e2b/fixture.json");

fn candidate() -> Value {
    serde_json::from_slice(FIXTURE).unwrap()
}
fn reject(v: &Value) {
    assert!(verify(&serde_json::to_vec(v).unwrap()).is_err());
}

#[test]
fn valid_fixture_and_compact_json() {
    let record = verify(FIXTURE).unwrap();
    assert_eq!(record.sequence, 4);
    assert_eq!(record.epoch, 2);
    assert_eq!(record.pockets, vec![("427".into(), 1, 18), ("428".into(), 2, 81), ("430".into(), 0, 12)]);
    assert_eq!(verify(&serde_json::to_vec(&candidate()).unwrap()).unwrap(), record);
}

#[test]
fn tamper_each_committed_field() {
    for i in 0..4 {
        for field in ["approval", "authority_root", "state_root", "history_root", "checkpoint"] {
            let mut v = candidate();
            v["events"][i][field] = json!("0".repeat(64));
            reject(&v);
        }
        for field in ["sequence", "epoch"] {
            let mut v = candidate();
            v["events"][i][field] = json!(99);
            reject(&v);
        }
        let mut v = candidate();
        v["events"][i]["pockets"][2][2] = json!(13);
        reject(&v);
    }
    for field in ["authority_root", "state_root", "history_root", "checkpoint"] {
        let mut v = candidate();
        v["genesis"][field] = json!("0".repeat(64));
        reject(&v);
    }
}

#[test]
fn structural_mutations() {
    let mut v = candidate();
    v["schema"] = json!("HL2A");
    reject(&v);
    for count in 0..4 {
        let mut v = candidate();
        v["events"].as_array_mut().unwrap().truncate(count);
        reject(&v);
    }
    let mut v = candidate();
    let events = v["events"].as_array_mut().unwrap();
    events.swap(1, 2);
    reject(&v);
    let mut v = candidate();
    let events = v["events"].as_array_mut().unwrap();
    events.push(events[0].clone());
    reject(&v);
    for path in ["top", "genesis", "event"] {
        let mut v = candidate();
        match path {
            "top" => v["unknown"] = json!(true),
            "genesis" => v["genesis"]["unknown"] = json!(true),
            _ => v["events"][0]["unknown"] = json!(true),
        }
        reject(&v);
    }
    let mut v = candidate();
    v["genesis"] = json!([]);
    reject(&v);
    let mut v = candidate();
    v["events"][0] = json!([]);
    reject(&v);
    reject(&json!([]));
    let mut duplicate = b"{\"schema\":\"HL2B\",".to_vec();
    duplicate.extend_from_slice(&FIXTURE[1..]);
    assert!(verify(&duplicate).is_err());
    let mut trailing = FIXTURE.to_vec();
    trailing.extend_from_slice(b"{}");
    assert!(verify(&trailing).is_err());
    assert!(verify(&FIXTURE[..FIXTURE.len()/2]).is_err());
    assert!(verify(&[b'x'; MAX_BYTES+1]).is_err());
    assert!(verify(&[0xff]).is_err());
}

#[test]
fn changed_request_even_with_recomputed_witness_approval() {
    for (old, new) in [
        ("|relay|", "|ori|"), ("|428|", "|427|"), ("|27|", "|28|"),
        ("|27|", "|027|"), ("|1|1|", "|2|1|"), ("|1|1|", "|1|2|"),
        ("|0|27|", "|1|27|"), ("|set|", "|rotate|"), ("|428|", "|429|"),
    ] {
        let mut v = candidate();
        let raw = v["events"][0]["request"].as_str().unwrap().replace(old, new);
        v["events"][0]["approval"] = json!(hex(&hash("approval", raw.as_bytes())));
        v["events"][0]["request"] = json!(raw);
        reject(&v);
    }
}

#[test]
fn independent_policy_and_bounds_checks() {
    let start = State::genesis();
    let mut prior = start.clone();
    let fixture: Evidence = serde_json::from_slice(FIXTURE).unwrap();
    for event in fixture.events.iter().take(3) {
        prior = transition(&prior, &event.request, &APPROVALS).unwrap();
    }
    let cases = [
        (&start, "1|1|relay|set|427|0|5", "authority"),
        (&start, "1|1|relay|set|430|0|5", "authority"),
        (&start, "1|1|ori|rotate|-|1|2", "rotation authority/encoding"),
        (&start, "1|1|relay|set|428|1|5", "version"),
        (&start, "1|1|relay|set|428|0|05", "noncanonical number"),
        (&start, "2|1|relay|set|428|0|5", "stale/replay/sequence"),
        (&prior, "4|2|relay|set|428|1|5", "authority"),
        (&prior, "4|1|ori|set|428|1|5", "epoch"),
        (&prior, "4|2|admin|rotate|-|2|3", "unknown policy"),
    ];
    for (state, fields, reason) in cases {
        let raw = format!("HL2B|{fields}|{}", state.record().unwrap().checkpoint);
        let approval = hex(&hash("approval", raw.as_bytes()));
        assert_eq!(transition(state, &raw, &[&approval]).err(), Some(reason));
    }
    let mut high = start.clone();
    high.seq = 64;
    let raw = format!("HL2B|65|1|relay|set|428|0|5|{}", high.record().unwrap().checkpoint);
    assert_eq!(transition(&high, &raw, &[&hex(&hash("approval", raw.as_bytes()))]).err(),
        Some("stale/replay/sequence"));
    let mut full = start.clone();
    full.pockets[1].1 = 9999;
    let raw = format!("HL2B|1|1|relay|set|428|9999|5|{}", full.record().unwrap().checkpoint);
    assert_eq!(transition(&full, &raw, &[&hex(&hash("approval", raw.as_bytes()))]).err(), Some("version"));
}

#[test]
fn trusted_approval_not_from_evidence() {
    let raw = format!("HL2B|1|1|relay|set|428|0|28|{ANCHOR}");
    assert_eq!(transition(&State::genesis(), &raw, &APPROVALS).err(), Some("approval"));
}
