---------------------------- MODULE SyncProtocol ----------------------------
\* Protocol model of the local-first write-ahead sync in
\* apps/app/src/sync/SyncEngine.ts.
\*
\* Each action names the method it models. Two event tokens, one writing
\* device, one restoring device, plus a second device that only inserts into
\* the remote log. That second device is what makes the model reject the
\* tempting wrong fix to lastPulledId.
\*
\* PullBeforeSnapshot is a code fact, not a choice. Keep it in step with
\* saveSnapshot before trusting a verdict. See .agents/skills/verify-sync-protocol.
EXTENDS Naturals, FiniteSets, Sequences, TLC

CONSTANTS
  WriterEvents,
  ForeignEvents,
  PullBeforeSnapshot

VARIABLES
  writerLog,      \* Event -> {0,1}: events on the writing device
  writerQueue,    \* Seq(Events): local ids awaiting a confirmed remote insert
  writerCursor,   \* Nat: lastPulledId on the writing device
  remote,         \* Event -> Nat: 0 = absent, n = remote id
  remoteSeq,      \* Nat: highest remote id assigned
  blob,           \* SUBSET Events: snapshot payload
  checkpoint,     \* record: present, asOf, count
  restoreLog,     \* Event -> 0..2: multiset on the fresh device
  restoreCursor   \* Nat: lastPulledId on the fresh device

vars == <<writerLog, writerQueue, writerCursor, remote, remoteSeq,
          blob, checkpoint, restoreLog, restoreCursor>>

Events == WriterEvents \cup ForeignEvents

NSorted == Cardinality(Events)

NoCheckpoint == [present |-> FALSE, asOf |-> 0, count |-> 0]

TypeOK ==
  /\ writerLog \in [Events -> {0,1}]
  /\ writerQueue \in Seq(Events)
  /\ writerCursor \in 0..NSorted
  /\ remote \in [Events -> 0..NSorted]
  /\ remoteSeq \in 0..NSorted
  /\ blob \subseteq Events
  /\ checkpoint \in
       {NoCheckpoint} \cup
       {[present |-> TRUE, asOf |-> a, count |-> c]
          : a \in 0..NSorted, c \in 0..NSorted}
  /\ restoreLog \in [Events -> 0..2]
  /\ restoreCursor \in 0..NSorted

LocalEvents == {e \in Events : writerLog[e] = 1}
QueueEvents == {writerQueue[i] : i \in 1..Len(writerQueue)}

\* logEvent (SyncEngine.ts:101) -> EventStore.append (EventStore.ts:36), whose
\* queue row carries the local id.
Write(e) ==
  /\ e \in WriterEvents
  /\ writerLog[e] = 0
  /\ writerLog' = [writerLog EXCEPT ![e] = 1]
  /\ writerQueue' = Append(writerQueue, e)
  /\ UNCHANGED <<writerCursor, remote, remoteSeq, blob, checkpoint,
                restoreLog, restoreCursor>>

\* doFlushQueue (SyncEngine.ts:161). The insert assigns remote ids and the
\* queue is cleared. The cursor is untouched here: it moves only when a pull
\* consumes remote rows.
Flush ==
  /\ Len(writerQueue) > 0
  /\ LET q == writerQueue
         n == Len(q)
         idOf(e) == remoteSeq + CHOOSE i \in 1..n : q[i] = e
     IN /\ remote' = [e \in Events |->
                       IF e \in QueueEvents THEN idOf(e) ELSE remote[e]]
        /\ remoteSeq' = remoteSeq + n
        /\ writerQueue' = <<>>
        /\ UNCHANGED <<writerLog, writerCursor, blob, checkpoint,
                      restoreLog, restoreCursor>>

\* Another device inserts into the shared remote log. Modelled by pullAndMerge
\* seeing a row this device did not write.
ForeignWrite(e) ==
  /\ e \in ForeignEvents
  /\ remote[e] = 0
  /\ writerLog[e] = 0
  /\ remoteSeq' = remoteSeq + 1
  /\ remote' = [remote EXCEPT ![e] = remoteSeq + 1]
  /\ UNCHANGED <<writerLog, writerQueue, writerCursor, blob, checkpoint,
                restoreLog, restoreCursor>>

\* pullAndMerge (SyncEngine.ts:266, cursor advance at :322).
WriterPull ==
  /\ writerCursor < remoteSeq
  /\ writerLog' = [e \in Events |->
                     IF remote[e] > writerCursor THEN 1 ELSE writerLog[e]]
  /\ writerCursor' = remoteSeq
  /\ UNCHANGED <<writerQueue, remote, remoteSeq, blob, checkpoint,
                restoreLog, restoreCursor>>

\* saveSnapshot (SyncEngine.ts:338). flushQueue runs first (:353), then
\* pullAndMerge (before the read), then the payload is every local event.
\* PullBeforeSnapshot states that fact: the cursor covers the remote log up to
\* the highest row the pull consumed before the blob is read.
SaveSnapshot ==
  /\ Len(writerQueue) = 0
  /\ (PullBeforeSnapshot => writerCursor = remoteSeq)
  /\ blob' = LocalEvents
  /\ checkpoint' = [present |-> TRUE,
                    asOf |-> writerCursor,
                    count |-> Cardinality(LocalEvents)]
  /\ UNCHANGED <<writerLog, writerQueue, writerCursor, remote, remoteSeq,
                restoreLog, restoreCursor>>

\* doRestoreFromCloud (SyncEngine.ts:449). Steps 5 to 6: wipe, append the
\* snapshot, set lastPulledId to the snapshot's asOfRemoteId (:551-563), then
\* pull the delta (:569).
Restore ==
  /\ checkpoint.present
  /\ Cardinality(blob) = checkpoint.count
  /\ restoreLog' = [e \in Events |-> IF e \in blob THEN 1 ELSE 0]
  /\ restoreCursor' = checkpoint.asOf
  /\ UNCHANGED <<writerLog, writerQueue, writerCursor, remote, remoteSeq,
                blob, checkpoint>>

\* The delta pull inside doRestoreFromCloud (:569) -> pullAndMerge (:279).
RestorePull ==
  /\ restoreCursor < remoteSeq
  /\ restoreLog' = [e \in Events |->
                     IF remote[e] > restoreCursor
                     THEN restoreLog[e] + 1 ELSE restoreLog[e]]
  /\ restoreCursor' = remoteSeq
  /\ UNCHANGED <<writerLog, writerQueue, writerCursor, remote, remoteSeq,
                blob, checkpoint>>

\* doRestoreFromCloud without a checkpoint (:481-484): full pull from id=0.
FullPull ==
  /\ ~checkpoint.present
  /\ restoreLog' = [e \in Events |-> IF remote[e] > 0 THEN 1 ELSE 0]
  /\ restoreCursor' = remoteSeq
  /\ UNCHANGED <<writerLog, writerQueue, writerCursor, remote, remoteSeq,
                blob, checkpoint>>

Init ==
  /\ writerLog = [e \in Events |-> 0]
  /\ writerQueue = <<>>
  /\ writerCursor = 0
  /\ remote = [e \in Events |-> 0]
  /\ remoteSeq = 0
  /\ blob = {}
  /\ checkpoint = NoCheckpoint
  /\ restoreLog = [e \in Events |-> 0]
  /\ restoreCursor = 0

Next ==
  \/ \E e \in WriterEvents : Write(e)
  \/ Flush
  \/ \E e \in ForeignEvents : ForeignWrite(e)
  \/ WriterPull
  \/ SaveSnapshot
  \/ Restore
  \/ RestorePull
  \/ FullPull

Spec == Init /\ [][Next]_vars

\* ---------------------------------------------------------------------------
\* Properties
\* ---------------------------------------------------------------------------

\* Every event appears at most once on the restored device. This is the harm
\* property: a duplicated history double-counts progress after a fresh-device
\* restore.
NoDuplicateHistory ==
  \A e \in Events : restoreLog[e] <= 1

\* Everything the snapshot claims to cover is actually in it. Without this, a
\* cursor moved past a row the blob omits would never pull that row again, so
\* the row is lost rather than duplicated. This is the invariant that rejects
\* advancing the cursor straight to this device's own inserted ids.
SnapshotCursorCoveredByContents ==
  ~checkpoint.present \/ \A e \in Events :
    (remote[e] > 0 /\ remote[e] <= checkpoint.asOf) => e \in blob

\* A successful flush leaves every local event on the server.
FlushCoversLocalLog ==
  Len(writerQueue) = 0 => \A e \in Events : writerLog[e] = 1 => remote[e] > 0

=============================================================================
