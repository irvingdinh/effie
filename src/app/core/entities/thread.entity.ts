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

  /**
   * Owning workspace id. Plain column + index, no `@ManyToOne` relation —
   * the cascade on workspace delete is handled at the service layer via
   * the `workspace.deleted` event, not at the DB level.
   */
  @Column()
  @Index()
  workspaceId!: string;

  @Column()
  name!: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // Indexed because the threads sidebar paginates ORDER BY lastActivityAt DESC.
  @Column()
  @Index()
  lastActivityAt!: Date;
}
