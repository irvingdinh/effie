import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "threads" })
export class ThreadEntity {
  @PrimaryColumn()
  id!: string;

  // WHY: plain column + index, no `@ManyToOne` — cascade on workspace
  // delete is service-layer / event-driven (see DECISIONS.md), not a DB FK.
  @Column()
  @Index()
  workspaceId!: string;

  @Column()
  name!: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // WHY: indexed because the threads sidebar paginates
  // ORDER BY lastActivityAt DESC.
  @Column()
  @Index()
  lastActivityAt!: Date;

  // WHY: claude assigns a session uuid on the first turn (top-level
  // `session_id` in the `result` event); we persist it and pass it back via
  // `--resume` on subsequent turns. Null means "no turn has happened yet".
  @Column({ type: "text", nullable: true })
  sessionId!: string | null;

  @Column({ type: "text", nullable: true })
  model!: string | null;

  @Column({ type: "text", nullable: true })
  effort!: string | null;

  @Column({ type: "text", nullable: true })
  permissionMode!: string | null;
}
