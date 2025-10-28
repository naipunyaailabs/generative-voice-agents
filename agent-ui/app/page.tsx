"use client";
import React, { useEffect, useState, useRef } from "react";
import styles from "./page.module.css";
// Import the Ultravox client SDK
import { UltravoxSession } from "ultravox-client";

type Agent = {
  id: string;
  name: string;
  avatar: string;
  description: string;
};

type TranscriptEntry = {
  role: "user" | "agent";
  text: string;
  final: boolean;
};

export default function Home() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversationActive, setConversationActive] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState("disconnected");
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  
  const sessionRef = useRef<UltravoxSession | null>(null);
  
  useEffect(() => {
    // Fetch agents data
    fetch("/agents.json")
      .then((res) => res.json())
      .then(setAgents)
      .catch((err) => console.error("Failed to fetch agents:", err));
    
    // Initialize Ultravox session
    const session = new UltravoxSession();
    sessionRef.current = session;
    
    // Listen for status changes
    session.addEventListener('status', (event) => {
      console.log('Session status changed: ', session.status);
      if (session.status === 'disconnected') {
        setConnectionStatus("disconnected");
        setConversationActive(false);
      } else if (session.status === 'connecting') {
        setConnectionStatus("connecting");
      } else if (session.status === 'idle' || session.status === 'listening' || 
                 session.status === 'thinking' || session.status === 'speaking') {
        setConnectionStatus("connected");
      }
    });
    
    // Listen for transcript updates
    session.addEventListener('transcripts', (event) => {
      console.log('Transcripts updated: ', session.transcripts);
      // Convert Ultravox transcripts to our format
      const newTranscripts = session.transcripts.map(t => ({
        role: t.speaker as "user" | "agent",
        text: t.text,
        final: t.isFinal
      }));
      setTranscript(newTranscripts);
    });
    
    // Listen for errors
    session.addEventListener('error', (event) => {
      console.error('Session error: ', event);
      setError("Session error: " + event.type);
    });
    
    // Cleanup function
    return () => {
      if (session && session.status !== 'disconnected') {
        session.leaveCall();
      }
    };
  }, []);

  const startConversation = async (agentId: string) => {
    if (!sessionRef.current) {
      setError("Ultravox session not initialized");
      return;
    }
    
    setLoading(true);
    setError(null);
    
    try {
      // First, get the join URL from our server
      const response = await fetch("http://localhost:3002/api/initiate-call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId }),
      });
      
      const data = await response.json();
      
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to get join URL");
      }
      
      // Join the call using the Ultravox SDK
      sessionRef.current.joinCall(data.joinUrl);
      setConversationActive(true);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Unknown error occurred";
      setError(errorMessage);
      console.error("Failed to start conversation:", errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const endConversation = async () => {
    if (sessionRef.current) {
      try {
        await sessionRef.current.leaveCall();
      } catch (err) {
        console.error("Error leaving call:", err);
      }
    }
    
    setConversationActive(false);
    setTranscript([]);
  };

  return (
    <div className={styles.container}>
      <h1 className={styles.title}>Voice Agent Conversation</h1>
      
      {error && <div className={styles.error}>Error: {error}</div>}
      
      <div className={styles.statusIndicator}>
        Connection Status: <span className={connectionStatus === "connected" ? styles.connected : styles.disconnected}>
          {connectionStatus}
        </span>
      </div>
      
      {conversationActive ? (
        <div className={styles.conversationPanel}>
          <div className={styles.transcriptContainer}>
            <h2>Live Conversation</h2>
            <div className={styles.transcript}>
              {transcript.map((entry, index) => (
                <div 
                  key={index} 
                  className={`${styles.transcriptEntry} ${
                    entry.role === 'user' ? styles.user : styles.agent
                  }`}
                >
                  <strong>{entry.role === 'user' ? 'You' : 'Agent'}:</strong> {entry.text}
                </div>
              ))}
            </div>
            <button className={styles.endBtn} onClick={endConversation}>
              End Conversation
            </button>
          </div>
        </div>
      ) : (
        <>
          <h2 className={styles.subtitle}>Select Your Agent</h2>
          <div className={styles.agentGrid}>
            {agents.map((agent) => (
              <div
                key={agent.id}
                className={`${styles.agentCard} ${selected === agent.id ? styles.selected : ""}`}
                onClick={() => setSelected(agent.id)}
              >
                <img src={agent.avatar} alt={agent.name} className={styles.avatar} />
                <h2 className={styles.agentName}>{agent.name}</h2>
                <p className={styles.agentDescription}>{agent.description}</p>
                {selected === agent.id && (
                  <button
                    className={styles.playBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      startConversation(agent.id);
                    }}
                    disabled={loading || connectionStatus === "connecting"}
                  >
                    {loading ? "Starting..." : "🎤 Start Conversation"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}