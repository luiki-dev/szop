# The demo's Redis (PH-39 spec, 2.7, point 2): ElastiCache in the private
# subnets, one node and no failover, recreated every session like the
# database, so there are no snapshots. It holds the rate limits' counters
# only, so nothing in it is worth keeping.

# Reached from the app's tasks only, on Redis's port. No egress rule: Redis
# opens no connection of its own.
resource "aws_security_group" "redis" {
  name        = "szop-demo-redis"
  description = "Redis of the Szop demo"
  vpc_id      = aws_vpc.main.id

  tags = { Name = "szop-demo-redis" }
}

resource "aws_vpc_security_group_ingress_rule" "redis_from_task" {
  security_group_id            = aws_security_group.redis.id
  description                  = "Redis from the app tasks"
  ip_protocol                  = "tcp"
  from_port                    = 6379
  to_port                      = 6379
  referenced_security_group_id = aws_security_group.task.id

  tags = { Name = "szop-demo-redis-from-task" }
}

resource "aws_elasticache_subnet_group" "main" {
  name       = "szop-demo"
  subnet_ids = [aws_subnet.private_a.id, aws_subnet.private_b.id]

  tags = { Name = "szop-demo" }
}

# The token is read as an ephemeral value, so it reaches neither the plan nor
# the state (the same pattern as infra/base's). CI's plan role may not read
# parameters, so plan_only skips the read; the deploy role may read this one
# parameter (infra/base, ci_roles.tf).
ephemeral "aws_ssm_parameter" "redis_auth_token" {
  count = var.plan_only ? 0 : 1

  arn = local.redis_auth_token_arn
}

resource "aws_elasticache_replication_group" "main" {
  # The name infra/base's deploy role allows, in the group's ARN: only this
  # one can exist (PH-39 spec, 2.7, point 1).
  replication_group_id = "szop-demo"
  description          = "Redis of the Szop demo"

  # The closest version to compose.yaml's 7.2 image that ElastiCache offers.
  engine         = "redis"
  engine_version = "7.1"
  node_type      = "cache.t4g.micro"

  # Both set, not num_cache_clusters: the deploy role's conditions refuse a
  # create without num_node_groups, or with any replica.
  num_node_groups            = 1
  replicas_per_node_group    = 0
  automatic_failover_enabled = false
  multi_az_enabled           = false

  subnet_group_name  = aws_elasticache_subnet_group.main.name
  security_group_ids = [aws_security_group.redis.id]

  # The engine's default, named: without a name AWS checks the deploy role
  # against parametergroup:*, and the role allows the defaults only.
  # The rule warns that a default group cannot be edited; the demo edits none.
  # tflint-ignore: aws_elasticache_replication_group_default_parameter_group
  parameter_group_name = "default.redis7"

  # Both encryptions are required by the deploy role's conditions.
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true

  # The version is only read when the token is: a plan without it passes
  # neither (the provider needs the two together).
  auth_token_wo         = one(ephemeral.aws_ssm_parameter.redis_auth_token[*].value)
  auth_token_wo_version = var.plan_only ? null : 1

  # Recreated every session (ADR 0008, decision 19).
  snapshot_retention_limit = 0
  apply_immediately        = true

  tags = { Name = "szop-demo" }
}
