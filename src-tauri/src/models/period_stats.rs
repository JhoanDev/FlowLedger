use serde::Serialize;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeekPoint {
    /// Monday of the week (YYYY-MM-DD, local time).
    pub week_start: String,
    pub work_seconds: i64,
    pub study_seconds: i64,
    pub session_count: i64,
    pub avg_rating: Option<f64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HourCell {
    /// 0 = Monday … 6 = Sunday.
    pub weekday: i64,
    pub hour: i64,
    pub seconds: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DurationBucket {
    /// `lt15`, `15to30`, `30to60`, `60to120` or `gt120` (minutes).
    pub key: String,
    pub count: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RankedItem {
    pub id: i64,
    pub name: String,
    pub color: String,
    pub seconds: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PeriodStats {
    /// Length of the period in days; None = all time.
    pub days: Option<i64>,
    pub session_count: i64,
    pub work_seconds: i64,
    pub study_seconds: i64,
    pub avg_duration_seconds: i64,
    pub avg_rating: Option<f64>,
    pub weekly: Vec<WeekPoint>,
    pub hourly: Vec<HourCell>,
    pub duration_buckets: Vec<DurationBucket>,
    pub work_by_project: Vec<RankedItem>,
    pub study_by_tag: Vec<RankedItem>,
}
