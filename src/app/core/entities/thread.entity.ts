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
}
