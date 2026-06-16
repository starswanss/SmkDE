import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Line, Doughnut } from "react-chartjs-2";
import {
  Chart as ChartJS, ArcElement, LineElement, PointElement,
  LinearScale, CategoryScale, Filler, Tooltip
} from "chart.js";

ChartJS.register(ArcElement, LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip);

const supabase = createClient(
  "https://umnhozpgxtwkdpxxbmqs.supabase.co",
  "sb_publishable_nUtise-MeApfYSu4f0vyUA_mijgn49t"
);

export default function GasDashboard() {
  const [latest, setLatest] = useState(null);
  const [history, setHistory] = useState([]);
  const [trend, setTrend] = useState({ labels: [], data: [] });
  const [counts, setCounts] = useState({ total: 0, alerts: 0 });
  const [realtimeStatus, setRealtimeStatus] = useState("กำลังเชื่อมต่อ...");

  useEffect(() => {
    supabase
      .from("gas_readings")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data, error }) => {
        if (error) { console.error("Load error:", error); return; }
        if (!data) return;
        console.log("Loaded initial data:", data.length, "rows");
        setLatest(data[0]);
        setHistory(data.slice(0, 10));
        setTrend({
          labels: [...data].reverse().map(r => new Date(r.created_at).toLocaleTimeString("th-TH")),
          data: [...data].reverse().map(r => parseFloat(r.gas_level ?? 0).toFixed(1))
        });
        setCounts({ total: data.length, alerts: data.filter(r => r.is_alert).length });
      });

    const channel = supabase
      .channel("gas_readings_changes")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "gas_readings" }, ({ new: row }) => {
        console.log("Real-time data received:", row);
        setLatest(row);
        setHistory(prev => [row, ...prev].slice(0, 10));
        setTrend(prev => ({
          labels: [...prev.labels, new Date(row.created_at).toLocaleTimeString("th-TH")].slice(-20),
          data: [...prev.data, parseFloat(row.gas_level ?? 0).toFixed(1)].slice(-20)
        }));
        setCounts(prev => ({
          total: prev.total + 1,
          alerts: prev.alerts + (row.is_alert ? 1 : 0)
        }));
      })
      .subscribe((status) => {
        console.log("Supabase realtime status:", status);
        if (status === "SUBSCRIBED") setRealtimeStatus("เชื่อมต่อแล้ว ✅");
        else if (status === "CLOSED") setRealtimeStatus("การเชื่อมต่อปิดแล้ว ❌");
        else if (status === "CHANNEL_ERROR") setRealtimeStatus("เกิดข้อผิดพลาด ❌");
        else setRealtimeStatus(status);
      });

    return () => supabase.removeChannel(channel);
  }, []);

  const level = parseFloat(latest?.gas_level ?? 0);
  const isAlert = latest?.is_alert;
  const gaugeColor = level >= 30 ? "#E24B4A" : level >= 15 ? "#EF9F27" : "#378ADD";

  return (
    <div style={{ maxWidth: 900, margin: "0 auto", padding: "2rem 1rem", fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
        <h1 style={{ fontSize: 22, fontWeight: 500 }}>Gas detector dashboard</h1>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 12, color: "#888" }}>Realtime: {realtimeStatus}</div>
          <div style={{ fontSize: 12, color: "#888" }}>
            อัพเดท {latest ? new Date(latest.created_at).toLocaleTimeString("th-TH") : "--"}
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12, marginBottom: "1.5rem" }}>
        {[
          { label: "Gas level", value: level.toFixed(1) + "%", sub: "AO: " + (latest?.raw_value ?? "--") },
          { label: "Status", value: isAlert ? "Alert!" : "Normal", sub: "DO: " + (latest?.do_state == 1 ? "Detected" : "Normal"), color: isAlert ? "#E24B4A" : "#1D9E75" },
          { label: "Total alerts", value: counts.alerts, sub: "ครั้ง" },
          { label: "Readings", value: counts.total, sub: "รายการ" }
        ].map((m, i) => (
          <div key={i} style={{ background: "#f5f5f5", borderRadius: 8, padding: "1rem" }}>
            <div style={{ fontSize: 12, color: "#888", marginBottom: 6 }}>{m.label}</div>
            <div style={{ fontSize: 24, fontWeight: 500, color: m.color ?? "#111" }}>{m.value}</div>
            <div style={{ fontSize: 12, color: "#888", marginTop: 4 }}>{m.sub}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 12, marginBottom: "1.5rem" }}>
        <div style={{ background: "#fff", border: "0.5px solid #ddd", borderRadius: 12, padding: "1rem", textAlign: "center" }}>
          <div style={{ fontSize: 13, color: "#888", marginBottom: "1rem" }}>Gas level gauge</div>
          <Doughnut data={{
            datasets: [{ data: [level, 100 - level], backgroundColor: [gaugeColor, "#eee"], borderWidth: 0, circumference: 180, rotation: 270 }]
          }} options={{ cutout: "70%", plugins: { legend: { display: false }, tooltip: { enabled: false } } }} />
          <div style={{ fontSize: 28, fontWeight: 500, color: gaugeColor, marginTop: -20 }}>{level.toFixed(1)}%</div>
          <div style={{ fontSize: 12, color: "#888" }}>เกณฑ์เตือน: 30%</div>
        </div>

        <div style={{ background: "#fff", border: "0.5px solid #ddd", borderRadius: 12, padding: "1rem" }}>
          <div style={{ fontSize: 13, color: "#888", marginBottom: "1rem" }}>Real-time trend</div>
          <div style={{ height: 200 }}>
            <Line data={{
              labels: trend.labels,
              datasets: [{ label: "Gas %", data: trend.data, borderColor: gaugeColor, backgroundColor: gaugeColor + "15", borderWidth: 2, fill: true, tension: 0.4, pointRadius: 3 }]
            }} options={{
              responsive: true, maintainAspectRatio: false,
              plugins: { legend: { display: false } },
              scales: { y: { min: 0, max: 100, ticks: { callback: v => v + "%" } }, x: { ticks: { maxTicksLimit: 6 } } }
            }} />
          </div>
        </div>
      </div>

      <div style={{ background: "#fff", border: "0.5px solid #ddd", borderRadius: 12, padding: "1rem" }}>
        <div style={{ fontSize: 13, color: "#888", marginBottom: "1rem" }}>ประวัติล่าสุด</div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>{["เวลา","AO raw","Gas level","DO state","สถานะ"].map(h => (
              <th key={h} style={{ textAlign: "left", padding: "6px 8px", borderBottom: "0.5px solid #eee", color: "#888", fontWeight: 500 }}>{h}</th>
            ))}</tr>
          </thead>
          <tbody>
            {history.length === 0 ? (
              <tr><td colSpan={5} style={{ textAlign: "center", padding: "1.5rem", color: "#888" }}>รอข้อมูล...</td></tr>
            ) : history.map((r, i) => (
              <tr key={i} style={{ background: r.is_alert ? "#fff0f0" : "transparent" }}>
                <td style={{ padding: "7px 8px", borderBottom: "0.5px solid #eee" }}>{new Date(r.created_at).toLocaleTimeString("th-TH")}</td>
                <td style={{ padding: "7px 8px", borderBottom: "0.5px solid #eee" }}>{r.raw_value}</td>
                <td style={{ padding: "7px 8px", borderBottom: "0.5px solid #eee" }}>{parseFloat(r.gas_level).toFixed(1)}%</td>
                <td style={{ padding: "7px 8px", borderBottom: "0.5px solid #eee" }}>{r.do_state == 1 ? "Detected" : "Normal"}</td>
                <td style={{ padding: "7px 8px", borderBottom: "0.5px solid #eee" }}>
                  <span style={{ background: r.is_alert ? "#ffeded" : "#edfff5", color: r.is_alert ? "#E24B4A" : "#1D9E75", padding: "2px 8px", borderRadius: 6, fontSize: 12 }}>
                    {r.is_alert ? "Alert" : "Normal"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}